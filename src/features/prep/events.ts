/**
 * What the prep route streams to the page, one JSON object per line (NDJSON), and how the page reads it.
 * Shared by the server and the browser.
 */
import type { Provider } from "./provider";
import type { Verification } from "./verify/types";

export interface Source {
  url: string;
  title?: string;
}

/** Why a run stopped short of a finished prep. */
export type FailureCode =
  | "not_configured"
  | "not_signed_in"
  | "invalid"
  | "not_found"
  | "rate_limited"
  | "refused"
  | "api"
  /** The model provider's shared free quota is used up (Gemini's free tier): not counted against hers. */
  | "provider_quota"
  /** Every model the provider offers was too busy to take the run. */
  | "provider_busy"
  | "storage";

/** Why a finished run is only partly written: out of time, out of length, the API failed or declined midway. */
export type PartialReason = "time" | "length" | "api" | "refused";

export type PrepEvent =
  | { type: "started"; id: string; createdAt: string }
  | { type: "phase"; phase: "grounding" | "researching" | "writing" }
  /** Which model writes it, and whether it can search the web; sent again if another model takes over. */
  | { type: "model"; provider: Provider; model: string; webSearch: boolean }
  | { type: "search"; query: string }
  | { type: "fetch"; url: string }
  | { type: "text"; text: string }
  /** The run starts again on another model: the text so far is dropped. */
  | { type: "reset" }
  /** The whole text as saved, in place of what was streamed: the site's Chinese names put in (zh-names.ts). */
  | { type: "content"; text: string }
  | { type: "sources"; sources: Source[]; knownUrls: string[] }
  | { type: "done"; status: "done" | "partial"; reason?: PartialReason }
  | { type: "error"; code: FailureCode; retryAt?: string }
  /** The web check (POST /api/games/<id>/prep/<prep>/verify): checking against the site's data, then Google. */
  | { type: "check"; phase: "data" | "search" }
  /** The check's result, with the prep's text (corrected from the site's data where it contradicted it). */
  | { type: "checked"; verification: Verification; content: string; error?: string };

export function encodeEvent(event: PrepEvent): string {
  return `${JSON.stringify(event)}\n`;
}

/**
 * Reads a stream of NDJSON events, calling `onEvent` for each complete line. Lines split across chunks are
 * put back together; a malformed line is skipped.
 */
export async function readEvents(body: ReadableStream<Uint8Array>, onEvent: (event: PrepEvent) => void) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  const flush = (line: string) => {
    if (!line.trim()) return;
    try {
      onEvent(JSON.parse(line) as PrepEvent);
    } catch {
      // A broken line can only come from a cut-off connection; the rest still reads.
    }
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffered += decoder.decode(value, { stream: true });
    const lines = buffered.split("\n");
    buffered = lines.pop() ?? "";
    lines.forEach(flush);
  }
  flush(buffered + decoder.decode());
}
