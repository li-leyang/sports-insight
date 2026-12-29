import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The service worker, at the site's root so it can look after every page. Built once per deploy with that
 * deploy's version in it, so each deploy is a new worker the open app notices (browsers compare the bytes).
 */
export function GET() {
  const source = readFileSync(join(process.cwd(), "src/features/pwa/service-worker.js"), "utf8");
  return new Response(source.replace("__APP_VERSION__", process.env.SW_BUILD_ID ?? "dev"), {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      // Browsers check for a new worker on their own; this keeps any cache in between from answering for them.
      "cache-control": "public, max-age=0, must-revalidate",
    },
  });
}
