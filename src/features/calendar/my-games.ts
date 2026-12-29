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
export const getMyGames = cache(async (): Promise<Game[]> => {
  const refs = await getMyGameRefs();
  const teamIds = [...new Set(refs.map((r) => r.teamId))];
  const schedules = await Promise.all(teamIds.map((id) => getTeamSchedule(id).catch(() => [] as Game[])));
  const byId = new Map(schedules.flat().map((g) => [g.id, g]));
  return refs.flatMap((r) => byId.get(r.gameId) ?? []).sort((a, b) => a.date.localeCompare(b.date));
});
