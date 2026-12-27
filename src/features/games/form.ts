import type { Game } from "@/lib/nba/types";

export interface RecentForm {
  /** The last games, newest first. */
  games: Game[];
  wins: number;
  losses: number;
  /** The current run of wins or losses, over every finished game given (not just the last few). */
  streak?: { won: boolean; n: number };
}

/**
 * A team's form from its finished games (newest first): the last `count` with their record, and its
 * current streak. Pure, unit tested in tests/unit/form.test.ts.
 */
export function recentForm(past: Game[], teamId: string, count = 10): RecentForm {
  const won = (g: Game) => (g.home.team.id === teamId ? g.home : g.away).winner === true;
  const games = past.slice(0, count);
  const wins = games.filter(won).length;
  let n = 0;
  while (n < past.length && won(past[n]) === won(past[0])) n++;
  return { games, wins, losses: games.length - wins, streak: n ? { won: won(past[0]), n } : undefined };
}
