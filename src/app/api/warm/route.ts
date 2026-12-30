import { connection } from "next/server";
import { warmCaches } from "@/features/schedule/warm";
import { isScheduled } from "@/lib/cron";

/** Long enough for a cold start of everything (a season of box scores, the records' 90 players); Hobby allows 300. */
export const maxDuration = 120;

/**
 * Warms the shared cache on its own, for a manual run: the schedule does it from `/api/tick`
 * (src/features/schedule/warm.ts). Answers which reads failed, if any, with a 500.
 */
async function handle(request: Request) {
  await connection();
  if (!isScheduled(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const result = await warmCaches();
  return Response.json(result, { status: result.ok ? 200 : 500, headers: { "cache-control": "no-store" } });
}

export { handle as GET, handle as POST };
