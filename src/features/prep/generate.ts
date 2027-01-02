import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { teamName } from "@/i18n/names";
import { siteZhNames } from "@/i18n/site-zh-names";
import { claudeClient } from "@/lib/anthropic/client";
import { geminiClient } from "@/lib/gemini/client";
import type { Game } from "@/lib/nba/types";
import type { Database } from "@/lib/supabase/database.types";
import type { PrepEvent, Source } from "./events";
import { groundingText, groundingUrls, tipOffLine } from "./grounding";
import { gameFacts } from "./grounding-data";
import type { PrepInput } from "./inputs";
import { buildUserMessage, systemPrompt, type Research } from "./prompt";
import type { ModelChoice } from "./provider";
import { normalizeUrl } from "./sections";
import { deletePrep, finishPrep, refundRun, saveProgress, type PrepProgress } from "./store";
import type { WriteRequest, WriteResult } from "./writers/types";
import { writeWithClaude } from "./writers/claude";
import { writeWithGemini } from "./writers/gemini";

/** How often the text written so far is saved, so a cut-off run keeps it. */
const SAVE_EVERY_MS = 4_000;

export interface RunOptions {
  supabase: SupabaseClient<Database>;
  prepId: string;
  game: Game;
  input: PrepInput;
  /** The provider and models to write with (src/features/prep/provider.ts). */
  choice: ModelChoice;
  /** The reader's time zone, for "today" in the site's numbers. */
  timeZone: string;
  /** When the run must stop writing (epoch ms), so it is saved before the platform's limit ends it. */
  deadline: number;
  emit: (event: PrepEvent) => void;
}

/**
 * Writes one prep: gathers the site's data on the game, then has the chosen model research the web (where it
 * can) and write the brief, monologue and questions, streaming the text as it comes and saving it as it goes.
 * Ends with `done` (maybe partial, when time or length ran out) or `error`; never throws.
 */
export async function runPrep(options: RunOptions): Promise<void> {
  const { supabase, prepId, game, input, choice, timeZone, deadline, emit } = options;
  const progress: PrepProgress = { content: "", sources: [], knownUrls: [], searches: [] };
  const known = new Set<string>();
  const cited = new Map<string, Source>();
  let lastSave = Date.now();
  // Saves run one after another, and the end waits for them: a slow save of what was written so far must
  // never land after the finished prep and cut its end off.
  let saving: Promise<void> = Promise.resolve();
  let writing = false;
  const addKnown = (url: string) => {
    if (!known.has(url)) {
      known.add(url);
      progress.knownUrls.push(url);
    }
  };
  const sink: WriteRequest["sink"] = {
    model: (model, webSearch) => emit({ type: "model", provider: choice.provider, model, webSearch }),
    text: (delta) => {
      if (!writing) {
        writing = true;
        emit({ type: "phase", phase: "writing" });
      }
      progress.content += delta;
      emit({ type: "text", text: delta });
      if (Date.now() - lastSave > SAVE_EVERY_MS) {
        lastSave = Date.now();
        const snapshot = { ...progress };
        saving = saving
          .then(() => saveProgress(supabase, prepId, snapshot))
          .catch((error: unknown) => console.error(`Saving prep ${prepId} failed`, error));
      }
    },
    reset: () => {
      progress.content = "";
      emit({ type: "reset" });
    },
    search: (query) => {
      progress.searches.push(query);
      emit({ type: "search", query });
    },
    fetch: (url) => emit({ type: "fetch", url }),
    known: addKnown,
    source: (url, title) => {
      addKnown(url);
      const key = normalizeUrl(url);
      const had = cited.get(key);
      if (!had) {
        cited.set(key, { url, title: title ?? undefined });
        progress.sources = [...cited.values()];
      } else if (!had.title && title) had.title = title;
    },
  };

  emit({ type: "phase", phase: "grounding" });
  const facts = await gameFacts(game, timeZone);
  groundingUrls(facts).forEach(addKnown);
  const promptGame = {
    home: { name: game.home.team.name, zh: teamName(game.home.team, "zh") },
    away: { name: game.away.team.name, zh: teamName(game.away.team, "zh") },
    tipOff: tipOffLine(game.date),
  };
  const siteData = groundingText(facts);
  const now = new Date();
  const prompt = (research: Research) => ({
    system: systemPrompt(research),
    user: buildUserMessage(promptGame, input, siteData, now, research),
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(0, deadline - Date.now()));
  emit({ type: "phase", phase: "researching" });
  const request: WriteRequest = { prompt, models: choice.models, signal: controller.signal, sink };
  let result: WriteResult;
  if (choice.provider === "claude") {
    const client = claudeClient();
    result = client
      ? await writeWithClaude(client, request)
      : { outcome: { status: "failed", code: "not_configured" }, model: choice.models[0], webSearch: false };
  } else {
    const client = geminiClient();
    result = client
      ? await writeWithGemini(client, request)
      : { outcome: { status: "failed", code: "not_configured" }, model: choice.models[0], webSearch: false };
  }
  clearTimeout(timer);
  // Written from the site's data alone: its ESPN page is the source.
  if (!result.webSearch) groundingUrls(facts).forEach((url) => sink.source(url, "ESPN"));

  const { outcome } = result;
  const saved = {
    model: result.model,
    webSearch: result.webSearch,
    usage: result.usage,
  };
  await saving;
  if (outcome.status === "failed") {
    if (outcome.code === "provider_quota" || outcome.code === "provider_busy") {
      // The provider turned it away before writing anything (Gemini's free quota is shared by the whole
      // site): the run doesn't count against hers, and there is nothing to keep.
      await refundRun(supabase, prepId);
      await deletePrep(supabase, prepId);
    } else {
      await finishPrep(supabase, prepId, progress, { status: "failed", error: outcome.code, ...saved });
    }
    emit({ type: "error", code: outcome.code, retryAt: outcome.retryAt });
    return;
  }
  const reason = outcome.status === "partial" ? outcome.reason : undefined;
  // The site's Chinese names for any the model left in English, saved and shown in place of the streamed text.
  const named = siteZhNames(progress.content);
  if (named !== progress.content) {
    progress.content = named;
    emit({ type: "content", text: named });
  }
  await finishPrep(supabase, prepId, progress, { status: outcome.status, error: reason, ...saved });
  emit({ type: "sources", sources: progress.sources, knownUrls: progress.knownUrls });
  emit({ type: "done", status: outcome.status, reason });
}
