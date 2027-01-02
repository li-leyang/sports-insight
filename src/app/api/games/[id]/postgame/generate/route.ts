import { after } from "next/server";
import { generateSchema } from "@/features/postgame/inputs";
import { preparedTeams, scheduleQuestions } from "@/features/postgame/poll";
import { generatePlan, interviewStatus, isEmptyPlan } from "@/features/postgame/status";
import { ensureSession, NotReady, readSets, readShortlist } from "@/features/postgame/store";
import { getAllowedUser } from "@/lib/auth";
import { getLiveGameFetched } from "@/lib/espn/client";
import { createClient } from "@/lib/supabase/server";

/** The run is written within the minute (src/features/postgame/generate.ts). */
export const maxDuration = 60;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/**
 * Her "Generate": in one model call, questions for every ticked player on both teams and each team's own, with
 * the game as it is now, written in the background; the page's checks pick the sets up. Within her limits. When
 * every one of them was already written at this very moment (same score, period and clock), nothing is called and
 * `{ current: true }` comes back, unless she insists (`force`). Nothing else writes questions for a player she
 * just ticked.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/games/[id]/postgame/generate">) {
  const [{ id }, user, supabase] = await Promise.all([params, getAllowedUser(), createClient()]);
  if (!user || !supabase) return json({ error: "not_signed_in" }, 401);
  // A body that can't be read is refused, never taken for "write everything": a request cut off on the way (the page
  // reloaded as PR's pick went out) would otherwise start a run for every player and team, on her quota.
  const input = generateSchema.safeParse(await request.json().catch(() => undefined));
  if (!input.success || !/^\d{1,20}$/.test(id)) return json({ error: "invalid" }, 400);
  try {
    const [session, live] = await Promise.all([ensureSession(supabase, id), getLiveGameFetched(id)]);
    const game = live.data;
    if (!game) return json({ error: "not_found" }, 404);
    // The workspace opens at tip-off and closes when the interview is done.
    if (interviewStatus(game, session, Date.now()) !== "live") return json({ error: "closed" }, 409);
    const [ticked, sets] = await Promise.all([readShortlist(supabase, session.id), readSets(supabase, session.id)]);
    const plan = generatePlan({
      sets,
      ticked,
      teams: preparedTeams(game, session),
      game,
      confirmed: session.picks.map((p) => p.playerId),
      force: input.data.force,
      ...(input.data.players && { only: input.data.players }),
    });
    if (isEmptyPlan(plan)) return json({ current: true });
    const started = await scheduleQuestions({
      supabase,
      session,
      game,
      plan,
      checkpoint: "manual",
      trigger: "manual",
      keepAlive: (work) => after(work),
    });
    if (started.notConfigured) return json({ error: "not_configured" }, 503);
    if (!started.runId) return json({ error: "rate_limited", retryAt: started.retryAt }, 429);
    return json({ runId: started.runId, plan });
  } catch (error) {
    if (error instanceof NotReady) return json({ error: "not_ready" }, 503);
    console.error(`Post-game generation for ${id} failed`, error);
    return json({ error: "api" }, 502);
  }
}
