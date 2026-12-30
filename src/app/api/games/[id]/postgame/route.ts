import { after } from "next/server";
import { checkGame } from "@/features/postgame/poll";
import { NotReady } from "@/features/postgame/store";
import { getAllowedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** A run started by this check is written within the minute (src/features/postgame/generate.ts). */
export const maxDuration = 60;

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/**
 * One check of a game while her post-game page is open (every 20-30 seconds): the game as ESPN has it now, the
 * question sets written since `?since=`, and her runs. A newly reached checkpoint starts its sets here, written
 * after the answer is sent, so they are ready by the next check. Signed-in, allowlisted readers only (the proxy
 * skips API routes, so the check is here).
 */
export async function GET(request: Request, { params }: RouteContext<"/api/games/[id]/postgame">) {
  const [{ id }, user, supabase] = await Promise.all([params, getAllowedUser(), createClient()]);
  if (!user || !supabase) return json({ error: "not_signed_in" }, 401);
  if (!/^\d{1,20}$/.test(id)) return json({ error: "not_found" }, 404);
  const since = new URL(request.url).searchParams.get("since") ?? undefined;
  const validSince = since && !Number.isNaN(Date.parse(since)) ? since : undefined;
  try {
    return json(await checkGame(supabase, id, validSince, (work) => after(work)));
  } catch (error) {
    if (error instanceof NotReady) return json({ error: "not_ready" }, 503);
    console.error(`Post-game check of ${id} failed`, error);
    return json({ error: "api" }, 502);
  }
}
