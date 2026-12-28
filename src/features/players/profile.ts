/**
 * A player's profile in six parts of the game, as percentiles among the league's rotation players this
 * season, and the type of player that shape describes. Pure functions over the season's box-score numbers,
 * unit tested in tests/unit/player-profile.test.ts.
 */
import type { PlayerStats } from "@/features/stats/model";

/** The six axes, clockwise from the top: related ones sit side by side. */
export const AXES = ["scoring", "shooting", "efficiency", "rebounding", "defense", "playmaking"] as const;
export type Axis = (typeof AXES)[number];

export const ARCHETYPES = [
  "allround",
  "playmakingBig",
  "creator",
  "interiorScorer",
  "scorer",
  "floorGeneral",
  "rimProtector",
  "rebounder",
  "threeAndD",
  "shooter",
  "stopper",
  "stretchBig",
  "versatile",
  "role",
] as const;
export type Archetype = (typeof ARCHETYPES)[number];

/**
 * Levels by rank on Game Score a game among rotation players, sized to the league: about ten stars a
 * season, the twenty-odd All-Stars and those just behind, the best starters, a starting five for each of
 * the 30 teams, then the rest of the rotation. Ranks past the last named go to "bench".
 */
export const TIERS = [
  { tier: "superstar", top: 10 },
  { tier: "allStar", top: 30 },
  { tier: "qualityStarter", top: 75 },
  { tier: "starter", top: 150 },
  { tier: "rotation", top: 240 },
  { tier: "bench", top: Infinity },
] as const;
export type Tier = (typeof TIERS)[number]["tier"];

/** The level of a player ranked `rank` (1 is the best). */
export const tierOf = (rank: number): Tier => TIERS.find((t) => rank <= t.top)!.tier;

export interface AxisScore {
  axis: Axis;
  /** 1-99: the share of rotation players this one is ahead of. */
  pct: number;
}

export interface PlayerProfile {
  axes: AxisScore[];
  archetype: Archetype;
  /** Where the player ranks on Game Score a game among the pool (1 is the best), and the level that gives. */
  rank: number;
  tier: Tier;
  /** The best one or two axes, when they stand out (70th percentile and up), best first. */
  strengths: AxisScore[];
  /** The weakest axis, when it is clearly weak (30th percentile and under). */
  weakness?: AxisScore;
  /** The players compared with. */
  poolSize: number;
  /** Whether the player is in that pool; if not (few games or minutes), the shape is less reliable. */
  qualified: boolean;
}

/** Minutes a game, and the share of the most games anyone has played, to count as a rotation player. */
const MIN_MINUTES = 15;
const MIN_GAMES_SHARE = 0.4;
/** Three-point attempts a game below which a player's percentage says little; it counts as none. */
const MIN_THREES = 1;

/** The rotation players of a season: enough games, and enough minutes in them. */
export function rotationPool(all: PlayerStats[]): PlayerStats[] {
  const most = Math.max(0, ...all.map((s) => s.games));
  const games = Math.max(5, Math.ceil(most * MIN_GAMES_SHARE));
  return all.filter((s) => s.games >= games && s.min >= MIN_MINUTES);
}

/** The percentile of `value` among `values`, ties counted half: 1-99, so no one reads as off the scale. */
export function percentile(value: number, values: number[]): number {
  if (!values.length) return 50;
  let below = 0;
  let equal = 0;
  for (const v of values) {
    if (v < value) below++;
    else if (v === value) equal++;
  }
  return Math.min(99, Math.max(1, Math.round((100 * (below + equal / 2)) / values.length)));
}

/** Three-point percentage, or 0 with too few attempts to judge. */
const threePct = (s: PlayerStats) => (s.tpa >= MIN_THREES ? (s.tpPct ?? 0) : 0);

type Measure = (s: PlayerStats) => number;

/**
 * Each axis from the percentiles of the numbers behind it: `rank` gives a number's percentile among the
 * rotation players.
 */
const SCORES: Record<Axis, (rank: (measure: Measure) => number) => number> = {
  scoring: (rank) => rank((s) => s.pts),
  // Volume and accuracy from three alike: a shooter takes them and makes them.
  shooting: (rank) => (rank((s) => s.tpm) + rank(threePct)) / 2,
  efficiency: (rank) => rank((s) => s.tsPct ?? 0),
  rebounding: (rank) => rank((s) => s.reb),
  // The defense a box score records, by the better of steals (guards, wings) and blocks (bigs).
  defense: (rank) =>
    Math.max(
      rank((s) => s.stl),
      rank((s) => s.blk),
    ),
  playmaking: (rank) => rank((s) => s.ast),
};

/** "G", "F" or "C" from ESPN's position ("Point Guard", "Forward-Center"): the first named wins. */
export function positionGroup(position: string | undefined): "G" | "F" | "C" | undefined {
  const first = position?.split("-")[0] ?? "";
  if (/Center/i.test(first) || first === "C") return "C";
  if (/Forward/i.test(first) || /^(SF|PF|F)$/.test(first)) return "F";
  if (/Guard/i.test(first) || /^(PG|SG|G)$/.test(first)) return "G";
  return undefined;
}

/**
 * The type of player six percentiles and a position describe: the first rule that fits, from the rarest
 * shapes to the most common.
 */
export function archetype(p: Record<Axis, number>, position: "G" | "F" | "C" | undefined): Archetype {
  const big = position === "C";
  const all = AXES.map((a) => p[a]);
  if (Math.min(...all) >= 75) return "allround";
  if (big && p.playmaking >= 80) return "playmakingBig";
  if (p.scoring >= 85 && p.playmaking >= 80) return "creator";
  if (big && p.scoring >= 80) return "interiorScorer";
  if (p.scoring >= 85) return "scorer";
  if (p.playmaking >= 85) return "floorGeneral";
  if (big && p.rebounding >= 80 && p.defense >= 75) return "rimProtector";
  if (big && p.rebounding >= 80) return "rebounder";
  if (p.shooting >= 75 && p.defense >= 65) return "threeAndD";
  if (p.shooting >= 85) return "shooter";
  if (p.defense >= 85) return "stopper";
  if (big && p.shooting >= 65) return "stretchBig";
  if (all.reduce((a, b) => a + b, 0) / all.length >= 50) return "versatile";
  return "role";
}

/**
 * A player's profile against the season's rotation players. `all` is every player's season numbers, and
 * `stats` the player's own entry in it (so whether they are in the pool is known).
 */
export function playerProfile(
  stats: PlayerStats,
  all: PlayerStats[],
  position: string | undefined,
): PlayerProfile | undefined {
  const pool = rotationPool(all);
  if (pool.length < 20) return undefined;
  const rank = (measure: Measure) => percentile(measure(stats), pool.map(measure));
  const scores = Object.fromEntries(AXES.map((axis) => [axis, Math.round(SCORES[axis](rank))])) as Record<Axis, number>;
  const axes = AXES.map((axis) => ({ axis, pct: scores[axis] }));
  const ranked = [...axes].sort((a, b) => b.pct - a.pct);
  const lowest = ranked.at(-1)!;
  // Ahead of everyone else in the pool scores 1; the player's own entry isn't counted against them.
  const place = 1 + pool.filter((s) => s !== stats && s.gameScore > stats.gameScore).length;
  return {
    rank: place,
    tier: tierOf(place),
    axes,
    archetype: archetype(scores, positionGroup(position)),
    strengths: ranked.slice(0, 2).filter((a) => a.pct >= 70),
    weakness: lowest.pct <= 30 ? lowest : undefined,
    poolSize: pool.length,
    qualified: pool.includes(stats),
  };
}
