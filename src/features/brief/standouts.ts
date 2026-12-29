/**
 * Last night's best lines from the saved box scores: Hollinger's Game Score and what stood out (40 points, a
 * triple-double, a season or career high). Deterministic. Pure, unit tested in tests/unit/brief-standouts.test.ts.
 */
import type { BoxPlayer, BoxScore } from "@/lib/nba/types";
import type { Performance, PerformanceFlag } from "./model";

/** John Hollinger's Game Score: about 10 is an average game, 40 an outstanding one. */
export function gameScore(p: BoxPlayer): number {
  return (
    p.pts +
    0.4 * p.fgm -
    0.7 * p.fga -
    0.4 * (p.fta - p.ftm) +
    0.7 * p.oreb +
    0.3 * p.dreb +
    p.stl +
    0.7 * p.ast +
    0.7 * p.blk -
    0.4 * p.pf -
    p.tov
  );
}

/** True shooting: points per two shots, free throws counted at 0.44 of a shot. */
const trueShooting = (p: BoxPlayer) => (p.fga + 0.44 * p.fta > 0 ? p.pts / (2 * (p.fga + 0.44 * p.fta)) : 0);

export interface History {
  /** The player's most points in a game this season before this one, and how many games that covers. */
  seasonBest?: { pts: number; games: number };
  /** The game's recap says it was his career high. */
  careerHigh?: boolean;
}

export function flagsOf(p: BoxPlayer, history: History = {}): PerformanceFlag[] {
  const flags: PerformanceFlag[] = [];
  if (p.pts >= 50) flags.push("50pts");
  else if (p.pts >= 40) flags.push("40pts");
  const tens = [p.pts, p.reb, p.ast, p.stl, p.blk].filter((n) => n >= 10).length;
  if (tens >= 3) flags.push("tripleDouble");
  if (p.pts >= 20 && p.reb >= 20) flags.push("20-20");
  if ([p.pts, p.reb, p.ast, p.stl, p.blk].every((n) => n >= 5)) flags.push("fiveByFive");
  if (history.careerHigh) flags.push("careerHigh");
  // A season high means something once he has played a while, and when it is a real scoring night.
  else if (history.seasonBest && history.seasonBest.games >= 5 && p.pts >= 25 && p.pts > history.seasonBest.pts)
    flags.push("seasonHigh");
  if (p.pts >= 25 && trueShooting(p) >= 0.72) flags.push("efficient");
  return flags;
}

/** Every player's line in a game who played real minutes, with Game Score and flags. */
export function performancesOf(box: BoxScore, history: (playerId: string) => History = () => ({})): Performance[] {
  const [a, b] = box.teams;
  if (!a || !b) return [];
  return box.teams.flatMap((team) => {
    const opp = team === a ? b : a;
    return team.players
      .filter((p) => p.min >= 10)
      .map((p) => ({
        gameId: box.gameId,
        playerId: p.id,
        teamId: team.id,
        opponentId: opp.id,
        playedAt: box.date,
        line: {
          pts: p.pts,
          reb: p.reb,
          ast: p.ast,
          stl: p.stl,
          blk: p.blk,
          fgm: p.fgm,
          fga: p.fga,
          tpm: p.tpm,
          tpa: p.tpa,
          ftm: p.ftm,
          fta: p.fta,
          tov: p.tov,
          min: Math.round(p.min),
          score: [team.pts, opp.pts] as [number, number],
          won: team.pts > opp.pts,
        },
        gameScore: Math.round(gameScore(p) * 10) / 10,
        flags: flagsOf(p, history(p.id)),
      }));
  });
}

/** Standouts first: any flag, then Game Score. A night's top `n`, at most two from one team. */
export function standouts(list: Performance[], n: number): Performance[] {
  const weight = (p: Performance) =>
    p.gameScore +
    (p.flags.includes("50pts") ? 12 : p.flags.includes("40pts") ? 6 : 0) +
    (p.flags.includes("tripleDouble") ? 5 : 0) +
    (p.flags.includes("careerHigh") ? 4 : 0) +
    (p.flags.includes("20-20") ? 4 : 0);
  const perTeam = new Map<string, number>();
  const out: Performance[] = [];
  for (const p of [...list].sort((x, y) => weight(y) - weight(x))) {
    const count = perTeam.get(p.teamId) ?? 0;
    if (count >= 2) continue;
    perTeam.set(p.teamId, count + 1);
    out.push(p);
    if (out.length === n) break;
  }
  return out;
}

/** Whether a recap says a player set his career high: "Booker scored a career-high 58 points". */
export function recapCareerHigh(recap: string, playerName: string): boolean {
  const last = playerName
    .split(/\s+/)
    .filter((w) => !/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(w))
    .at(-1);
  if (!last) return false;
  // Sentences, not broken after a name's "Jr." or a "vs.".
  return recap.split(/(?<=[.!?])(?<!\b(?:Jr|Sr|St|vs)\.)\s+/).some((s) => {
    const career = s.search(/career[- ](high|best)/i);
    return career !== -1 && s.includes(last) && s.indexOf(last) < career && /points?/i.test(s);
  });
}
