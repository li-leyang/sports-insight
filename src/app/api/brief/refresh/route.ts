import { connection } from "next/server";
import { runJob } from "@/features/brief/ingest";
import { getAllowedUser } from "@/lib/auth";

/** One run of the news job, well within a function's time. */
export const maxDuration = 60;

/**
 * Refreshes the brief for a signed-in reader: when Today opens with a brief older than five minutes (the page
 * asks without `manual`), or from the refresh button (`{"manual": true}`, at most once a minute). Many readers
 * opening at once make one run: the others get `ran: false` and reload the brief when it is done.
 */
export async function POST(request: Request) {
  await connection();
  if (!(await getAllowedUser())) return Response.json({ error: "Not signed in" }, { status: 401 });
  if (!process.env.BRIEF_WRITE_TOKEN) return Response.json({ ran: false, ok: true, disabled: true });
  const body = (await request.json().catch(() => ({}))) as { manual?: unknown };
  const result = await runJob("news", body.manual === true ? "manual" : "open");
  return Response.json(
    { ran: result.ran, ok: result.ok, at: new Date().toISOString() },
    { headers: { "cache-control": "private, no-store" } },
  );
}
