import { teamExtra } from "@/i18n/names";
import type { Game } from "@/lib/nba/types";

/** Time zone of the arena hosting the game, used to show local tip-off time. */
export function gameTimeZone(game: Game): string | undefined {
  return teamExtra(game.home.team.id)?.timezone;
}

export function splitGames(games: Game[], now: Date): { upcoming: Game[]; past: Game[] } {
  const cutoff = now.getTime() - 4 * 60 * 60 * 1000; // a game in progress still counts as upcoming
  const upcoming = games.filter((g) => g.state !== "post" && new Date(g.date).getTime() >= cutoff);
  const past = games.filter((g) => g.state === "post").reverse();
  return { upcoming, past };
}
