import { connection } from "next/server";
import { BUILD } from "@/lib/version";

/**
 * The build the server runs now, for open pages and the installed app to notice a new deploy. Public (the
 * sign-in page checks too; the proxy skips API routes), and never cached by the browser, the CDN or a service
 * worker, so it always answers for the live deploy.
 */
export async function GET() {
  // Answer per request, not from a copy prerendered at build time.
  await connection();
  return Response.json(BUILD, { headers: { "cache-control": "no-store, max-age=0" } });
}
