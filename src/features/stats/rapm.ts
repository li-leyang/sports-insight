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

/** Every player's RAPM over the stints. */
export function rapm(stints: Stint[], lambda = RAPM_LAMBDA): Map<string, Rapm> {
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
  const rhs = new Float64Array(size);
  const played = new Float64Array(n);
  for (const row of rows) {
    const v = row.w * (row.y - average);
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
    [...index].map(([id, i]) => [id, { offense: beta[i], defense: -beta[n + i], poss: played[i] }] as const),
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
