/**
 * PR's picks: the player PR assigned for the interview. In a close game (within `DUAL_MODE_MARGIN`, or overtime)
 * PR can assign one on each team; otherwise one. A game that stops being close keeps the two picks it had, for her
 * to drop one. Pure, shared by the server and the page, unit tested in tests/unit/postgame-picks.test.ts.
 */
import { DUAL_MODE_MARGIN } from "./checkpoints";

export interface PrPick {
  playerId: string;
  teamId: string;
  /** When PR's pick was set. */
  at: string;
}

/** A close game, for two picks: on now, and within 8 points or in overtime. */
export function twoPicksOpen(game: { state: string; period?: number; homeScore: number; awayScore: number }): boolean {
  if (game.state !== "in") return false;
  return (game.period ?? 0) > 4 || Math.abs(game.homeScore - game.awayScore) <= DUAL_MODE_MARGIN;
}

/**
 * The picks with PR's new one: in a close game (`two`) or with two kept already, it takes the place of its team's
 * pick, or joins the other team's; otherwise it is the only one. The same player again changes nothing.
 */
export function withPick(picks: PrPick[], pick: PrPick, two: boolean): PrPick[] {
  if (picks.some((p) => p.playerId === pick.playerId)) return picks;
  if (!two && picks.length < 2) return [pick];
  const i = picks.findIndex((p) => p.teamId === pick.teamId);
  if (i >= 0) return picks.map((p, j) => (j === i ? pick : p));
  return [...picks, pick].slice(-2);
}

export const withoutPick = (picks: PrPick[], playerId: string): PrPick[] =>
  picks.filter((p) => p.playerId !== playerId);

/** The picks, the interviewed team's first. */
export function orderedPicks(picks: PrPick[], interviewTeamId?: string): PrPick[] {
  return [...picks].sort((a, b) => Number(b.teamId === interviewTeamId) - Number(a.teamId === interviewTeamId));
}
