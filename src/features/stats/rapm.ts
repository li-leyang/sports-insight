/**
 * Regularized adjusted plus-minus (RAPM): each player's effect on points per 100 possessions at each end,
 * with the nine others on the floor taken into account, from every stint of ten (see src/lib/espn/plays.ts).
 * A ridge regression, so players seen little stay near zero (average). Pure, unit tested in
 * tests/unit/rapm.test.ts.
 */
import type { Stint } from "@/lib/nba/types";

export interface Rapm {
  /** Points per 100 possessions added at the offensive end, and kept off at the defensive end (higher is better). */
  offense: number;
  defense: number;
  /** Possessions played, at both ends. */
  poss: number;
}

/**
 * How strongly estimates are pulled to zero, in possessions: about where the season's numbers held up best
 * from one half of 2024-25 to the other without flattening the defenders voted All-Defensive.
 */
export const RAPM_LAMBDA = 8000;
const ITERATIONS = 200;

/** The rates the defensive prior reads: steal, block and defensive rebound percentages, fouls and minutes a game. */
export interface DefenseRates {
  stlPct?: number;
  blkPct?: number;
  drebPct?: number;
  pf: number;
  min: number;
}

/**
 * The defense a player's box-score rates predict, in points per 100 possessions: a weighted least-squares
 * fit of 2022-23 to 2024-25 defensive RAPM (without a prior) on them. Each season fitted from the other two
 * gave nearly the same weights, and with it the defense axis held up better from one half of a season to
 * the other (0.48-0.56 to 0.58-0.65) with no fewer All-Defensive players ranked high.
 */
export function defensePrior(s: DefenseRates): number {
  const fouls36 = s.min > 0 ? (36 * s.pf) / s.min : 0;
  return -0.548 + 0.312 * (s.stlPct ?? 0) + 0.109 * (s.blkPct ?? 0) + 0.009 * (s.drebPct ?? 0) - 0.061 * fouls36;
}

/**
 * Every player's RAPM over the stints. `prior` gives what each player's defense is expected to be before
 * the stints are seen (0 when missing): estimates are pulled toward it rather than toward average, so a
 * player always on the floor with the same teammates isn't handed their share of the team's defense.
 */
export function rapm(stints: Stint[], lambda = RAPM_LAMBDA, prior?: (id: string) => number): Map<string, Rapm> {
  const index = new Map<string, number>();
  const idx = (id: string) => {
    let i = index.get(id);
    if (i === undefined) index.set(id, (i = index.size));
    return i;
  };
  // One row for each end of each stint: the offense's five, the defense's five, points per 100, weighted by
  // possessions.
  const rows: { off: number[]; def: number[]; y: number; w: number }[] = [];
  let points = 0;
  let poss = 0;
  for (const s of stints) {
    if (!(s.poss > 0)) continue;
    for (const [a, b] of [
      [0, 1],
      [1, 0],
    ] as const) {
      rows.push({ off: s.players[a].map(idx), def: s.players[b].map(idx), y: (100 * s.pts[a]) / s.poss, w: s.poss });
      points += s.pts[a];
      poss += s.poss;
    }
  }
  const n = index.size;
  if (!n) return new Map();
  const average = (100 * points) / poss;

  // Offense coefficients first, then defense (points allowed): solve (XᵀWX + λI)β = XᵀW(y - average).
  const size = 2 * n;
  const times = (x: Float64Array) => {
    const out = new Float64Array(size);
    for (const row of rows) {
      let v = 0;
      for (const i of row.off) v += x[i];
      for (const i of row.def) v += x[n + i];
      v *= row.w;
      for (const i of row.off) out[i] += v;
      for (const i of row.def) out[n + i] += v;
    }
    for (let i = 0; i < size; i++) out[i] += lambda * x[i];
    return out;
  };
  // Solve for the difference from the prior: points per 100 less what the priors already explain.
  const expected = new Float64Array(n);
  if (prior) for (const [id, i] of index) expected[i] = prior(id) || 0;
  const rhs = new Float64Array(size);
  const played = new Float64Array(n);
  for (const row of rows) {
    // A defense expected to be good (positive) allows fewer points.
    const v = row.w * (row.y - average + row.def.reduce((sum, i) => sum + expected[i], 0));
    for (const i of row.off) {
      rhs[i] += v;
      played[i] += row.w;
    }
    for (const i of row.def) {
      rhs[n + i] += v;
      played[i] += row.w;
    }
  }
  const beta = conjugateGradient(times, rhs);
  return new Map(
    [...index].map(
      ([id, i]) => [id, { offense: beta[i], defense: expected[i] - beta[n + i], poss: played[i] }] as const,
    ),
  );
}

const dot = (a: Float64Array, b: Float64Array) => a.reduce((s, v, i) => s + v * b[i], 0);

/** Solves A x = b for a symmetric positive-definite A, given as `times` (x ↦ A x). */
function conjugateGradient(times: (x: Float64Array) => Float64Array, b: Float64Array): Float64Array {
  const x = new Float64Array(b.length);
  const r = b.slice();
  const p = r.slice();
  let rr = dot(r, r);
  const done = 1e-10 * rr;
  for (let k = 0; k < ITERATIONS && rr > done; k++) {
    const ap = times(p);
    const alpha = rr / dot(p, ap);
    for (let i = 0; i < x.length; i++) {
      x[i] += alpha * p[i];
      r[i] -= alpha * ap[i];
    }
    const next = dot(r, r);
    const ratio = next / rr;
    rr = next;
    for (let i = 0; i < p.length; i++) p[i] = r[i] + ratio * p[i];
  }
  return x;
}
