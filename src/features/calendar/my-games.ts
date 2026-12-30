import "server-only";

import { cache } from "react";
import { getTeamSchedule } from "@/lib/espn/client";
import type { Game } from "@/lib/nba/types";
import { createClient } from "@/lib/supabase/server";

export interface MyGameRef {
  gameId: string;
  /** The team she picked the game from; the game is read back from its schedule. */
  teamId: string;
}

export const getMyGameRefs = cache(async (): Promise<MyGameRef[]> => {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("my_games").select("game_id, team_id");
  if (error) throw new Error(`Could not load your games: ${error.message}`);
  return data.map((r) => ({ gameId: r.game_id, teamId: r.team_id }));
});

/** The games she covers, in date order, from the (cached) team schedules. */
export const getMyGames = cache(async (): Promise<Game[]> => gamesOf(await getMyGameRefs()));

/**
 * Covered games read back from their teams' (cached) schedules, in date order: the Prep tab's and calendar's
 * games, and the schedule's live windows (src/features/schedule/live.ts) for everyone's.
 */
export async function gamesOf(refs: readonly MyGameRef[]): Promise<Game[]> {
  const teamIds = [...new Set(refs.map((r) => r.teamId))];
  const schedules = await Promise.all(teamIds.map((id) => getTeamSchedule(id).catch(() => [] as Game[])));
  const byId = new Map(schedules.flat().map((g) => [g.id, g]));
  const ids = new Set<string>();
  return refs
    .flatMap((r) => {
      const game = byId.get(r.gameId);
      // Two people (or two of her teams) may cover the same game: it counts once.
      if (!game || ids.has(game.id)) return [];
      ids.add(game.id);
      return [game];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}
