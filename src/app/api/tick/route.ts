import { connection } from "next/server";
import { runTick } from "@/features/schedule/run";
import { isScheduled } from "@/lib/cron";

/** The slowest job's budget (src/features/schedule/tick.ts) and some room; Hobby allows up to 300. */
export const maxDuration = 180;

/**
 * The site's one schedule (`tick` in vercel.json, every 15 minutes): runs the jobs that are due and answers
 * each one's outcome, with a 500 when any failed, so the schedule's history shows it. The jobs' own routes
 * (`/api/travel/gmail/sync`, `/api/brief/news`, `/api/brief/media`, `/api/warm`, `/api/live-windows`) stay for
 * manual runs and the GitHub Actions fallback.
 */
async function handle(request: Request) {
  await connection();
  if (!isScheduled(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const result = await runTick();
  return Response.json(result, { status: result.ok ? 200 : 500, headers: { "cache-control": "no-store" } });
}

export { handle as GET, handle as POST };
