import type { NextRequest } from "next/server";
import { gmailSetup, syncAll } from "@/features/travel-import/gmail/sync";
import { isScheduled } from "@/lib/cron";

export const maxDuration = 60;

/**
 * The scheduled Gmail sync (vercel.json `schedules`, every 15 minutes). Vercel sends CRON_SECRET as a bearer
 * token; anything else is refused.
 */
async function run(request: NextRequest) {
  if (!isScheduled(request)) return new Response("Unauthorized", { status: 401 });
  const setup = gmailSetup();
  if (!setup) return Response.json({ accounts: 0, skipped: "Gmail sync is not set up" });
  return Response.json(await syncAll(setup), { headers: { "cache-control": "no-store" } });
}

export const GET = run;
export const POST = run;
