import { after } from "next/server";
import { generateSchema } from "@/features/postgame/inputs";
import { scheduleQuestions } from "@/features/postgame/poll";
import { ensureSession, NotReady } from "@/features/postgame/store";
import { getAllowedUser } from "@/lib/auth";
import { getLiveGameFetched } from "@/lib/espn/client";
import { createClient } from "@/lib/supabase/server";

/** The run is written within the minute (src/features/postgame/generate.ts). */
export const maxDuration = 60;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/**
 * Her "Generate now" for a team, or the refresh for the player PR just confirmed: starts a question run with the
 * game as it is now and writes it in the background; the page's checks pick the sets up. Within her limits.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/games/[id]/postgame/generate">) {
  const [{ id }, user, supabase] = await Promise.all([params, getAllowedUser(), createClient()]);
  if (!user || !supabase) return json({ error: "not_signed_in" }, 401);
  const input = generateSchema.safeParse(await request.json().catch(() => undefined));
  if (!input.success || !/^\d{1,20}$/.test(id)) return json({ error: "invalid" }, 400);
  try {
    const [session, live] = await Promise.all([ensureSession(supabase, id), getLiveGameFetched(id)]);
    const game = live.data;
    if (!game || ![game.home.teamId, game.away.teamId].includes(input.data.teamId)) {
      return json({ error: "not_found" }, 404);
    }
    const started = await scheduleQuestions({
      supabase,
      session,
      game,
      teamId: input.data.teamId,
      checkpoint: "manual",
      trigger: input.data.trigger,
      playerId: input.data.playerId,
      keepAlive: (work) => after(work),
    });
    if (started.notConfigured) return json({ error: "not_configured" }, 503);
    if (!started.runId) return json({ error: "rate_limited", retryAt: started.retryAt }, 429);
    return json({ runId: started.runId });
  } catch (error) {
    if (error instanceof NotReady) return json({ error: "not_ready" }, 503);
    console.error(`Post-game generation for ${id} failed`, error);
    return json({ error: "api" }, 502);
  }
}
