/**
 * Writes a prep with Claude: server-side web search and page reads, citations, prompt caching, and the
 * server's fallback model when the requested one declines.
 */
import { Anthropic } from "@/lib/anthropic/client";
import type { WriteOutcome, WriteRequest, WriteResult } from "./types";

type Messages = Anthropic.Beta.Messages.BetaMessageParam[];

/** Sites the research must not touch: they forbid automated access. */
const BLOCKED_DOMAINS = ["stats.nba.com", "spotrac.com"];

/** A server-tool turn that pauses is resumed at most this many times. */
const MAX_RESUMES = 4;

export async function writeWithClaude(
  client: Anthropic,
  { prompt, models, signal, sink }: WriteRequest,
): Promise<WriteResult> {
  const requested = models[0];
  const { system, user } = prompt("claude");
  const messages: Messages = [{ role: "user", content: user }];
  let model = requested;
  let wrote = false;
  let stopReason: string | null = null;
  const usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  const result = (outcome: WriteOutcome): WriteResult => ({ outcome, model, webSearch: true, usage });
  sink.model(model, true);

  try {
    for (let turn = 0; turn <= MAX_RESUMES; turn++) {
      const stream = client.beta.messages.stream(
        {
          model: requested,
          max_tokens: 64_000,
          betas: ["server-side-fallback-2026-07-01"],
          // A policy decline is retried on Anthropic's recommended fallback model, inside the same call.
          fallbacks: "default",
          thinking: { type: "adaptive" },
          // Medium (the model's default) leaves time for the research and the writing within the limit.
          output_config: { effort: "medium" },
          // The system prompt and tools never change, so every run reads them from the cache.
          cache_control: { type: "ephemeral" },
          system,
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
        { signal },
      );
      stream.on("text", (delta) => {
        wrote = true;
        sink.text(delta);
      });
      stream.on("citation", (citation) => {
        if (citation.type === "web_search_result_location") sink.source(citation.url, citation.title);
      });
      stream.on("contentBlock", (block) => {
        if (block.type === "fallback") {
          // The requested model declined and a fallback model writes the prep again from the start.
          sink.reset();
        } else if (block.type === "server_tool_use") {
          const value = block.input as { query?: unknown; url?: unknown } | null;
          if (block.name === "web_search" && typeof value?.query === "string") sink.search(value.query);
          else if (block.name === "web_fetch" && typeof value?.url === "string") sink.fetch(value.url);
        } else if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
          block.content.forEach((r) => sink.known(r.url));
        } else if (block.type === "web_fetch_tool_result" && block.content.type === "web_fetch_result") {
          sink.source(block.content.url, block.content.content.title);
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
    if (error instanceof Anthropic.APIUserAbortError || signal.aborted) {
      return result({ status: "partial", reason: "time" });
    }
    console.error("Claude request failed", error);
    return result(wrote ? { status: "partial", reason: "api" } : { status: "failed", code: "api" });
  }

  if (stopReason === "refusal") {
    return result(wrote ? { status: "partial", reason: "refused" } : { status: "failed", code: "refused" });
  }
  if (stopReason === "max_tokens") return result({ status: "partial", reason: "length" });
  if (stopReason === "pause_turn") return result({ status: "partial", reason: "time" });
  return result({ status: "done" });
}
