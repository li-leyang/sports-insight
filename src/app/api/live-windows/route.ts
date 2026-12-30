import { connection } from "next/server";
import { briefWriter } from "@/features/brief/store";
import { updateLiveWindows } from "@/features/schedule/live";
import { isScheduled } from "@/lib/cron";

export const maxDuration = 60;

/**
 * Works out and stores the live windows on its own (docs/brief.md, Live windows), for the GitHub Actions fallback
 * and manual runs: the schedule does it from `/api/tick` (src/features/schedule/live.ts). A 500 when it fails.
 */
async function handle(request: Request) {
  await connection();
  if (!isScheduled(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return Response.json(await updateLiveWindows(briefWriter()), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("Live windows failed", error);
    return Response.json({ error: String(error) }, { status: 500, headers: { "cache-control": "no-store" } });
  }
}

export { handle as GET, handle as POST };
