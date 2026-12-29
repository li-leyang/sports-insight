import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { Anthropic, claudeClient, PREP_MODEL } from "@/lib/anthropic/client";
import type { Game } from "@/lib/nba/types";
import type { Database } from "@/lib/supabase/database.types";
import type { FailureCode, PartialReason, PrepEvent, Source } from "./events";
import { groundingText, groundingUrls, tipOffLine } from "./grounding";
import { gameFacts } from "./grounding-data";
import type { PrepInput } from "./inputs";
import { buildUserMessage, SYSTEM_PROMPT } from "./prompt";
import { normalizeUrl } from "./sections";
import { finishPrep, saveProgress, type PrepProgress } from "./store";
import { teamName } from "@/i18n/names";

type Messages = Anthropic.Beta.Messages.BetaMessageParam[];

/** Sites the research must not touch: they forbid automated access. */
const BLOCKED_DOMAINS = ["stats.nba.com", "spotrac.com"];

/** How often the text written so far is saved, so a cut-off run keeps it. */
const SAVE_EVERY_MS = 4_000;
/** A server-tool turn that pauses is resumed at most this many times. */
const MAX_RESUMES = 4;

export interface RunOptions {
  supabase: SupabaseClient<Database>;
  prepId: string;
  game: Game;
  input: PrepInput;
  /** The reader's time zone, for "today" in the site's numbers. */
  timeZone: string;
  /** When the run must stop writing (epoch ms), so it is saved before the platform's limit ends it. */
  deadline: number;
  emit: (event: PrepEvent) => void;
}

/**
 * Writes one prep: gathers the site's data on the game, then has Claude research the web and write the brief,
 * monologue and questions, streaming the text as it comes and saving it as it goes. Ends with `done` (maybe
 * partial, when time or length ran out) or `error`; never throws.
 */
export async function runPrep({ supabase, prepId, game, input, timeZone, deadline, emit }: RunOptions): Promise<void> {
  const progress: PrepProgress = { content: "", sources: [], knownUrls: [], searches: [] };
  const known = new Set<string>();
  const cited = new Map<string, Source>();
  const addKnown = (url: string) => {
    if (!known.has(url)) {
      known.add(url);
      progress.knownUrls.push(url);
    }
  };
  const addSource = (url: string, title?: string | null) => {
    addKnown(url);
    const key = normalizeUrl(url);
    const had = cited.get(key);
    if (!had) {
      cited.set(key, { url, title: title ?? undefined });
      progress.sources = [...cited.values()];
    } else if (!had.title && title) had.title = title;
  };
  const fail = async (code: FailureCode) => {
    await finishPrep(supabase, prepId, progress, { status: "failed", error: code });
    emit({ type: "error", code });
  };

  const client = claudeClient();
  if (!client) return fail("not_configured");

  emit({ type: "phase", phase: "grounding" });
  const facts = await gameFacts(game, timeZone);
  groundingUrls(facts).forEach(addKnown);
  const userMessage = buildUserMessage(
    {
      home: { name: game.home.team.name, zh: teamName(game.home.team, "zh") },
      away: { name: game.away.team.name, zh: teamName(game.away.team, "zh") },
      tipOff: tipOffLine(game.date),
    },
    input,
    groundingText(facts),
    new Date(),
  );

  const messages: Messages = [{ role: "user", content: userMessage }];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(0, deadline - Date.now()));
  let lastSave = Date.now();
  let writing = false;
  let model: string = PREP_MODEL;
  let stopReason: string | null = null;
  const usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  emit({ type: "phase", phase: "researching" });

  try {
    for (let turn = 0; turn <= MAX_RESUMES; turn++) {
      const stream = client.beta.messages.stream(
        {
          model: PREP_MODEL,
          max_tokens: 64_000,
          betas: ["server-side-fallback-2026-07-01"],
          // A policy decline is retried on Anthropic's recommended fallback model, inside the same call.
          fallbacks: "default",
          thinking: { type: "adaptive" },
          // Medium (the model's default) leaves time for the research and the writing within the limit.
          output_config: { effort: "medium" },
          // The system prompt and tools never change, so every run reads them from the cache.
          cache_control: { type: "ephemeral" },
          system: SYSTEM_PROMPT,
          tools: [
            { type: "web_search_20260318", name: "web_search", max_uses: 8, blocked_domains: BLOCKED_DOMAINS },
            {
              type: "web_fetch_20260318",
              name: "web_fetch",
              max_uses: 4,
              blocked_domains: BLOCKED_DOMAINS,
              citations: { enabled: true },
              max_content_tokens: 20_000,
            },
          ],
          messages,
        },
        { signal: controller.signal },
      );
      stream.on("text", (delta) => {
        if (!writing) {
          writing = true;
          emit({ type: "phase", phase: "writing" });
        }
        progress.content += delta;
        emit({ type: "text", text: delta });
        if (Date.now() - lastSave > SAVE_EVERY_MS) {
          lastSave = Date.now();
          void saveProgress(supabase, prepId, { ...progress });
        }
      });
      stream.on("citation", (citation) => {
        if (citation.type === "web_search_result_location") addSource(citation.url, citation.title);
      });
      stream.on("contentBlock", (block) => {
        if (block.type === "fallback") {
          // The requested model declined and a fallback model writes the prep again from the start.
          progress.content = "";
          emit({ type: "reset" });
        } else if (block.type === "server_tool_use") {
          const value = block.input as { query?: unknown; url?: unknown } | null;
          if (block.name === "web_search" && typeof value?.query === "string") {
            progress.searches.push(value.query);
            emit({ type: "search", query: value.query });
          } else if (block.name === "web_fetch" && typeof value?.url === "string") {
            emit({ type: "fetch", url: value.url });
          }
        } else if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
          block.content.forEach((r) => addKnown(r.url));
        } else if (block.type === "web_fetch_tool_result" && block.content.type === "web_fetch_result") {
          addSource(block.content.url, block.content.content.title);
        }
      });
      const message = await stream.finalMessage();
      model = message.model;
      usage.input_tokens += message.usage.input_tokens;
      usage.output_tokens += message.usage.output_tokens;
      usage.cache_read_input_tokens += message.usage.cache_read_input_tokens ?? 0;
      usage.cache_creation_input_tokens += message.usage.cache_creation_input_tokens ?? 0;
      stopReason = message.stop_reason;
      if (stopReason !== "pause_turn") break;
      // A long server-tool turn paused: send it back unchanged and the server carries on.
      messages.push({ role: "assistant", content: message.content });
    }
  } catch (error) {
    clearTimeout(timer);
    if (error instanceof Anthropic.APIUserAbortError || controller.signal.aborted) {
      return end("partial", "time");
    }
    console.error(`Prep ${prepId}: Claude request failed`, error);
    return progress.content ? end("partial", "api") : fail("api");
  }
  clearTimeout(timer);

  if (stopReason === "refusal") return progress.content ? end("partial", "refused") : fail("refused");
  if (stopReason === "max_tokens") return end("partial", "length");
  if (stopReason === "pause_turn") return end("partial", "time");
  return end("done");

  async function end(status: "done" | "partial", reason?: PartialReason) {
    await finishPrep(supabase, prepId, progress, { status, error: reason, model, usage });
    emit({ type: "sources", sources: progress.sources, knownUrls: progress.knownUrls });
    emit({ type: "done", status, reason });
  }
}
