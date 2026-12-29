/**
 * What the prep route streams to the page, one JSON object per line (NDJSON), and how the page reads it.
 * Shared by the server and the browser.
 */

export interface Source {
  url: string;
  title?: string;
}

/** Why a run stopped short of a finished prep. */
export type FailureCode =
  | "not_configured"
  | "not_signed_in"
  | "not_set_up"
  | "invalid"
  | "not_found"
  | "rate_limited"
  | "refused"
  | "api"
  | "storage";

/** Why a finished run is only partly written: out of time, out of length, the API failed or declined midway. */
export type PartialReason = "time" | "length" | "api" | "refused";

export type PrepEvent =
  | { type: "started"; id: string; createdAt: string }
  | { type: "phase"; phase: "grounding" | "researching" | "writing" }
  | { type: "search"; query: string }
  | { type: "fetch"; url: string }
  | { type: "text"; text: string }
  /** A declined run starts again on a fallback model: the text so far is dropped. */
  | { type: "reset" }
  | { type: "sources"; sources: Source[]; knownUrls: string[] }
  | { type: "done"; status: "done" | "partial"; reason?: PartialReason }
  | { type: "error"; code: FailureCode; retryAt?: string };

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
