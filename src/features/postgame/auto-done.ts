import "server-only";

import { createClient as createPlainClient } from "@supabase/supabase-js";
import { getLiveGameFetched } from "@/lib/espn/client";
import type { Database } from "@/lib/supabase/database.types";
import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * A job of the site's schedule (/api/tick, every 15 minutes): finishes post-game interviews nobody finished, 2
 * hours after ESPN's final, so they move to the archive whether or not anyone has the page open. For each game
 * with an interview still open it records when ESPN says it ended (the "End Game" play) and lets the database
 * finish those 2 hours past it (public.end_postgame_game, migration 0021). It writes with the brief writer's
 * token (BRIEF_WRITE_TOKEN), like the push job, and sees only game ids and times.
 */
export async function finishEndedInterviews(): Promise<{ ok: boolean; detail: unknown }> {
  const env = getSupabaseEnv();
  const token = process.env.BRIEF_WRITE_TOKEN;
  if (!env || !token) return { ok: true, detail: { skipped: "needs Supabase and BRIEF_WRITE_TOKEN" } };
  const db = createPlainClient<Database>(env.url, env.key, { auth: { persistSession: false } });
  const open = await db.rpc("open_postgame_games", { token });
  if (open.error) {
    // Before migration 0021 there is nothing to finish.
    if (["PGRST202", "42883"].includes(open.error.code)) return { ok: true, detail: { skipped: "no migration 0021" } };
    return { ok: false, detail: open.error.message };
  }
  let finished = 0;
  const failed: string[] = [];
  for (const { game_id: gameId, ended_at: known } of open.data ?? []) {
    try {
      const ended = known ?? (await getLiveGameFetched(gameId)).data?.endedAt;
      if (!ended) continue;
      const done = await db.rpc("end_postgame_game", { token, game: gameId, ended });
      if (done.error) throw new Error(done.error.message);
      finished += done.data ?? 0;
    } catch (error) {
      failed.push(`${gameId}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { ok: failed.length === 0, detail: { open: open.data?.length ?? 0, finished, failed } };
}
