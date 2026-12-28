import type { BoxLine } from "./types";

/** Basketball-Reference's possession estimate for a team against an opponent (averaged with the opponent's). */
export function possessions(t: BoxLine, o: BoxLine): number {
  const one = (a: BoxLine, b: BoxLine) => {
    const orebShare = a.oreb + b.dreb > 0 ? a.oreb / (a.oreb + b.dreb) : 0;
    return a.fga + 0.4 * a.fta - 1.07 * orebShare * (a.fga - a.fgm) + a.tov;
  };
  return 0.5 * (one(t, o) + one(o, t));
}
