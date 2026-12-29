/**
 * Logs every network fetch the server makes (ESPN, Supabase, Wikipedia, weather...), one JSON line each,
 * for scripts/measure-latency.mjs to count per page load. Preload it into a local production server:
 *
 *   FETCH_LOG=/tmp/perf/fetches.jsonl NODE_OPTIONS="--import ./scripts/lib/fetch-log.mjs" npm run start
 *
 * It wraps the runtime's own fetch before Next.js wraps it, so cache hits ("use cache", the data cache) never
 * reach it: each line is a real request. Only the host and path are kept (no query string, no headers).
 */
import { appendFileSync } from "node:fs";

const file = process.env.FETCH_LOG;
if (file) {
  const original = globalThis.fetch;
  globalThis.fetch = async function loggedFetch(input, init) {
    const started = Date.now();
    const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
    const write = (status, bytes) =>
      appendFileSync(
        file,
        `${JSON.stringify({ at: started, ms: Date.now() - started, host: url.host, path: url.pathname, status, bytes })}\n`,
      );
    try {
      const response = await original(input, init);
      // The body's size without consuming it: a copy is read on the side.
      response
        .clone()
        .arrayBuffer()
        .then(
          (body) => write(response.status, body.byteLength),
          () => write(response.status, null),
        );
      return response;
    } catch (error) {
      write("error", null);
      throw error;
    }
  };
}
