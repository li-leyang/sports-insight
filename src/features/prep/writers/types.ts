/**
 * What the run asks of a model provider (src/features/prep/writers/claude.ts, gemini.ts): write the prep from
 * the prompt, reporting text, searches and sources as they come, and say how it ended. Writers never throw.
 */
import type { FailureCode, PartialReason } from "../events";
import type { Research } from "../prompt";

export interface WriterSink {
  /** The model writing now (sent again when another takes over) and whether it can search the web. */
  model(model: string, webSearch: boolean): void;
  text(delta: string): void;
  /** Another model starts over: the text so far is dropped. */
  reset(): void;
  search(query: string): void;
  fetch(url: string): void;
  /** An address the research turned up, so a link to it in the text counts as verified. */
  known(url: string): void;
  /** A page the research used: listed under the prep's sources. */
  source(url: string, title?: string | null): void;
}

export interface WriteRequest {
  /** The prompt for how the model can research (a provider may lose web search and fall back to none). */
  prompt(research: Research): { system: string; user: string };
  /** The models to try in order. */
  models: string[];
  signal: AbortSignal;
  sink: WriterSink;
}

export type WriteOutcome =
  | { status: "done" }
  | { status: "partial"; reason: PartialReason }
  | { status: "failed"; code: FailureCode; retryAt?: string };

export interface WriteResult {
  outcome: WriteOutcome;
  /** The model that wrote it (the API's own name for it when it says). */
  model: string;
  webSearch: boolean;
  usage?: Record<string, number>;
}
