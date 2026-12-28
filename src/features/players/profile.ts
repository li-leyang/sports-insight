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
 * Levels by overall rank among rotation players, sized to the league: about ten stars a season, the
 * twenty-odd All-Stars and those just behind, the best starters, a starting five for each of the 30 teams,
 * then the rest of the rotation. Ranks past the last named go to "bench".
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

export type Group = "G" | "F" | "C";

/** A player's season numbers and ESPN position, as the profile reads them. */
export interface Entry {
  stats: PlayerStats;
  position?: string;
}

export interface AxisScore {
  axis: Axis;
  /** 1-99: the share of the players compared with that this one is ahead of. */
  pct: number;
}

/** The six axes against one set of players: the whole league's rotation, or those at the same position. */
export interface Comparison {
  /** The position compared within; none for the league. */
  group?: Group;
  axes: AxisScore[];
  /** The best one or two axes, when they stand out (70th percentile and up), best first. */
  strengths: AxisScore[];
  /** The weakest axis, when it is clearly weak (30th percentile and under). */
  weakness?: AxisScore;
  poolSize: number;
}

export interface PlayerProfile {
  league: Comparison;
  /** Against the same position, when it is known and enough players share it. */
  position?: Comparison;
  /** From the league comparison, so a type means the same whichever is shown. */
  archetype: Archetype;
  /** Overall rank in the league's rotation (1 is the best): Game Score a game and the six axes, half each. */
  rank: number;
  tier: Tier;
  /** Whether the player is in the rotation pool; if not (few games or minutes), the shape is less reliable. */
  qualified: boolean;
}

/** Minutes a game, and the share of the most games anyone has played, to count as a rotation player. */
const MIN_MINUTES = 15;
const MIN_GAMES_SHARE = 0.4;
/** Attempts a game below which a percentage says little: few threes count as none, few free throws as unknown. */
const MIN_THREES = 1;
const MIN_FREE_THROWS = 1;
/** Fewer players than this make no comparison. */
const MIN_POOL = 20;

/** The rotation players of a season: enough games, and enough minutes in them. */
export function rotationPool<T extends { stats: PlayerStats }>(all: T[]): T[] {
  const most = Math.max(0, ...all.map((e) => e.stats.games));
  const games = Math.max(5, Math.ceil(most * MIN_GAMES_SHARE));
  return all.filter((e) => e.stats.games >= games && e.stats.min >= MIN_MINUTES);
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

/** "G", "F" or "C" from ESPN's position ("Point Guard", "Forward-Center"): the first named wins. */
export function positionGroup(position: string | undefined): Group | undefined {
  const first = position?.split("-")[0] ?? "";
  if (/Center/i.test(first) || first === "C") return "C";
  if (/Forward/i.test(first) || /^(SF|PF|F)$/.test(first)) return "F";
  if (/Guard/i.test(first) || /^(PG|SG|G)$/.test(first)) return "G";
  return undefined;
}

type Measure = (s: PlayerStats) => number | undefined;
const per36 = (s: PlayerStats, v: number) => (s.min > 0 ? (36 * v) / s.min : 0);

/**
 * The numbers behind the axes, as rates rather than per game, so a bench player's skills show and not only
 * their minutes. `avgTs` is the league's true shooting, for efficiency over average. Undefined: too little
 * to judge, left out of the axis.
 */
function measures(avgTs: number) {
  return {
    pts36: (s) => per36(s, s.pts),
    tpm36: (s) => per36(s, s.tpm),
    tp: (s) => (s.tpa >= MIN_THREES ? (s.tpPct ?? 0) : 0),
    ft: (s) => (s.fta >= MIN_FREE_THROWS ? s.ftPct : undefined),
    // Points of true shooting over average, times the share of plays used: efficiency that carries a load
    // counts for more than the same on a few open dunks.
    eff: (s) => (s.tsPct === undefined || s.usgPct === undefined ? undefined : (s.tsPct - avgTs) * s.usgPct),
    reb: (s) => s.rebPct,
    stl: (s) => s.stlPct,
    blk: (s) => s.blkPct,
    ast: (s) => s.astPct,
    astTo: (s) => s.astTo,
    gameScore: (s) => s.gameScore,
  } satisfies Record<string, Measure>;
}
type Key = keyof ReturnType<typeof measures>;

const mean = (values: (number | undefined)[]) => {
  const known = values.filter((v): v is number => v !== undefined);
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : 1;
};

/** Each axis from the percentiles of the numbers behind it (`pct` gives one, or undefined). */
const AXIS_SCORES: Record<Axis, (pct: (key: Key) => number | undefined) => number> = {
  scoring: (pct) => mean([pct("pts36")]),
  // Volume and accuracy from three, and free throws, the purest read of a shooting touch.
  shooting: (pct) => mean([pct("tpm36"), pct("tp"), pct("ft")]),
  efficiency: (pct) => mean([pct("eff")]),
  rebounding: (pct) => mean([pct("reb")]),
  // The defense a box score records, by the better of steals (guards, wings) and blocks (bigs).
  defense: (pct) => Math.max(pct("stl") ?? 1, pct("blk") ?? 1),
  // Creating for others, and doing it without giving the ball away.
  playmaking: (pct) => mean([pct("ast"), pct("astTo")]),
};

/** Scores players' six axes against a pool. */
function scorer(pool: PlayerStats[], avgTs: number) {
  const m = measures(avgTs);
  const keys = Object.keys(m) as Key[];
  const values = Object.fromEntries(
    keys.map((k) => [k, pool.map(m[k]).filter((v): v is number => v !== undefined)]),
  ) as Record<Key, number[]>;
  const pct = (s: PlayerStats) => (key: Key) => {
    const v = m[key](s);
    return v === undefined ? undefined : percentile(v, values[key]);
  };
  return {
    axes: (s: PlayerStats) =>
      Object.fromEntries(AXES.map((axis) => [axis, Math.round(AXIS_SCORES[axis](pct(s)))])) as Record<Axis, number>,
    pct: (s: PlayerStats, key: Key) => pct(s)(key),
  };
}

function compare(scores: Record<Axis, number>, poolSize: number, group?: Group): Comparison {
  const axes = AXES.map((axis) => ({ axis, pct: scores[axis] }));
  const ranked = [...axes].sort((a, b) => b.pct - a.pct);
  const lowest = ranked.at(-1)!;
  return {
    group,
    axes,
    strengths: ranked.slice(0, 2).filter((a) => a.pct >= 70),
    weakness: lowest.pct <= 30 ? lowest : undefined,
    poolSize,
  };
}

/**
 * The type of player six league percentiles and a position describe: the first rule that fits, from the
 * rarest shapes to the most common.
 */
export function archetype(p: Record<Axis, number>, position: Group | undefined): Archetype {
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
 * A player's profile against the season's rotation players, league-wide and at their position. `all` is
 * every player's entry, and `own` the player's entry in it (so whether they are in the pool is known).
 */
export function playerProfile(own: Entry, all: Entry[]): PlayerProfile | undefined {
  const pool = rotationPool(all);
  if (pool.length < MIN_POOL) return undefined;
  const stats = pool.map((e) => e.stats);
  const avgTs = mean(stats.map((s) => s.tsPct));
  const league = scorer(stats, avgTs);
  const leagueScores = league.axes(own.stats);

  const group = positionGroup(own.position);
  const peers = group ? pool.filter((e) => positionGroup(e.position) === group) : [];
  const position =
    group && peers.length >= MIN_POOL
      ? compare(
          scorer(
            peers.map((e) => e.stats),
            avgTs,
          ).axes(own.stats),
          peers.length,
          group,
        )
      : undefined;

  // Overall: impact (Game Score a game) and all-round ability (the six axes) count half each, so neither a
  // high-minutes volume shooter nor an efficient bench specialist is mistaken for a star.
  const overall = (s: PlayerStats) => {
    const axes = league.axes(s);
    return (league.pct(s, "gameScore")! + mean(AXES.map((a) => axes[a]))) / 2;
  };
  const mine = overall(own.stats);
  const place = 1 + stats.filter((s) => s !== own.stats && overall(s) > mine).length;
  return {
    league: compare(leagueScores, pool.length),
    position,
    archetype: archetype(leagueScores, group),
    rank: place,
    tier: tierOf(place),
    qualified: pool.includes(own),
  };
}
