import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { gmailSetup, syncAll } from "@/features/travel-import/gmail/sync";

export const maxDuration = 60;

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  return !!secret && header.length === expected.length && timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}

/**
 * The scheduled Gmail sync (vercel.json `schedules`, every 15 minutes). Vercel sends CRON_SECRET as a bearer
 * token; anything else is refused.
 */
async function run(request: NextRequest) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });
  const setup = gmailSetup();
  if (!setup) return Response.json({ accounts: 0, skipped: "Gmail sync is not set up" });
  return Response.json(await syncAll(setup), { headers: { "cache-control": "no-store" } });
}

export const GET = run;
export const POST = run;
