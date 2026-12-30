import { connection } from "next/server";
import { JOBS, type Job, runJob } from "@/features/brief/ingest";
import { isScheduled } from "@/lib/cron";

/**
 * Long enough for every source to time out once, and for a trade card (src/features/brief/trade-card-job.ts,
 * at most a minute and a half); Vercel Hobby allows up to 300.
 */
export const maxDuration = 240;

/**
 * Runs one of the brief's jobs ("news" or "media"), for the GitHub Actions fallback and manual runs: the schedule
 * runs them from `/api/tick` (src/features/schedule). Answers 200 when every source was read
 * (or the run was skipped because another is going), 500 with the failed sources otherwise, so the schedule's
 * history shows it.
 */
async function handle(request: Request, { params }: { params: Promise<{ job: string }> }) {
  await connection();
  if (!isScheduled(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { job } = await params;
  if (!JOBS.includes(job as Job)) return Response.json({ error: `Unknown job ${job}` }, { status: 404 });
  const result = await runJob(job as Job, "schedule");
  return Response.json(result, { status: result.ok ? 200 : 500, headers: { "cache-control": "no-store" } });
}

export { handle as GET, handle as POST };
