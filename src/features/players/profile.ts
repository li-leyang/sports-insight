/**
 * A player's profile in six parts of the game, as percentiles among the league's rotation players this
 * season, and the type of player that shape describes. Pure functions over the season's box-score numbers,
 * unit tested in tests/unit/player-profile.test.ts.
 */
import type { PlayerStats } from "@/features/stats/model";

/** The six axes, clockwise from the top: related ones sit side by side. */
export const AXES = ["scoring", "shooting", "efficiency", "rebounding", "defense", "playmaking"] as const;
export type Axis = (typeof AXES)[number];

/**
 * Kinds of player, by the shape of their six axes apart from how good they are (the tier says that): the
 * clusters the 2024-25 rotation fell into.
 */
export const ARCHETYPES = [
  "creator",
  "scorer",
  "shootingPlaymaker",
  "connector",
  "offensiveHub",
  "twoWayFrontcourt",
  "rimProtector",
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

/**
 * A player's season numbers, outside garbage time, with their defensive RAPM (src/features/stats/rapm.ts)
 * when the play-by-play has it.
 */
export type ProfileStats = PlayerStats & { defenseRapm?: number };

/** A player's season numbers and ESPN position, as the profile reads them. */
export interface Entry {
  stats: ProfileStats;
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
  /** A second type the shape is nearly as close to, if any. */
  alsoType?: Archetype;
  /** Overall rank in the league's rotation (1 is the best): Game Score a game and the six axes, half each. */
  rank: number;
  /** The same overall rank among rotation players at the position, out of `n`, when the position is compared. */
  positionRank?: { rank: number; n: number };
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

type Measure = (s: ProfileStats) => number | undefined;
const per36 = (s: PlayerStats, v: number) => (s.min > 0 ? (36 * v) / s.min : 0);

/** The league's rates over the pool, attempt-weighted: what small samples are pulled toward. */
export interface Priors {
  /** True shooting, three-point and free-throw percentages, 0-100. */
  ts: number;
  tp: number;
  ft: number;
}

export function priors(pool: PlayerStats[]): Priors {
  const sum = (f: (s: PlayerStats) => number) => pool.reduce((a, s) => a + f(s) * s.games, 0);
  const ratio = (a: number, b: number, fallback: number) => (b > 0 ? (100 * a) / b : fallback);
  return {
    ts: ratio(
      sum((s) => s.pts),
      2 * sum((s) => s.fga + 0.44 * s.fta),
      57,
    ),
    tp: ratio(
      sum((s) => s.tpm),
      sum((s) => s.tpa),
      36,
    ),
    ft: ratio(
      sum((s) => s.ftm),
      sum((s) => s.fta),
      78,
    ),
  };
}

/**
 * How many league-average attempts each percentage is blended with, about where each settles (where half of
 * what's seen is skill): shooting percentages swing on small samples, so a hot start on a few shots counts
 * for less than the same over a season.
 */
const SHRINK = { ts: 400, tp: 750, ft: 250 };

/** A percentage over `attempts` (a season's total), blended with `prior` over `weight` average attempts. */
export const shrunk = (made: number, attempts: number, prior: number, weight: number) =>
  (100 * made + prior * weight) / (attempts + weight);

/**
 * The numbers behind the axes, as rates rather than per game, so a bench player's skills show and not only
 * their minutes, with shooting percentages steadied toward the league's. Undefined: too little to judge,
 * left out of the axis.
 */
function measures(p: Priors) {
  const total = (s: PlayerStats, v: number) => v * s.games;
  const ts = (s: PlayerStats) => shrunk(total(s, s.pts) / 2, total(s, s.fga + 0.44 * s.fta), p.ts, SHRINK.ts);
  return {
    pts36: (s) => per36(s, s.pts),
    tpm36: (s) => per36(s, s.tpm),
    tp: (s) => (s.tpa >= MIN_THREES ? shrunk(total(s, s.tpm), total(s, s.tpa), p.tp, SHRINK.tp) : 0),
    ft: (s) => (s.fta >= MIN_FREE_THROWS ? shrunk(total(s, s.ftm), total(s, s.fta), p.ft, SHRINK.ft) : undefined),
    // Points of true shooting over average, times the share of plays used: efficiency that carries a load
    // counts for more than the same on a few open dunks.
    eff: (s) => (s.usgPct === undefined ? undefined : (ts(s) - p.ts) * s.usgPct),
    reb: (s) => s.rebPct,
    stl: (s) => s.stlPct,
    blk: (s) => s.blkPct,
    drapm: (s) => s.defenseRapm,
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

/**
 * Each axis's raw score from the percentiles of the numbers behind it (`pct` gives one, or undefined). Raw:
 * an average or a best-of two percentiles isn't one itself, so the scores are ranked again among the pool.
 */
const AXIS_SCORES: Record<Axis, (pct: (key: Key) => number | undefined) => number> = {
  scoring: (pct) => mean([pct("pts36")]),
  // Volume and accuracy from three, and free throws, the purest read of a shooting touch.
  shooting: (pct) => mean([pct("tpm36"), pct("tp"), pct("ft")]),
  efficiency: (pct) => mean([pct("eff")]),
  rebounding: (pct) => mean([pct("reb")]),
  // The defense a box score records, by the better of steals (guards, wings) and blocks (bigs), and the
  // defense it doesn't (staying in front, contesting, rotating), as the points kept off with the player on
  // the floor, half each. Either alone did worse on 2024-25: the box score missed defenders voted
  // All-Defensive for what it doesn't count, and RAPM swung more from one half of the season to the other.
  defense: (pct) => mean([Math.max(pct("stl") ?? 1, pct("blk") ?? 1), pct("drapm")]),
  // Creating for others, and doing it without giving the ball away.
  playmaking: (pct) => mean([pct("ast"), pct("astTo")]),
};

/** Scores players' six axes against a pool, as true percentiles (the pool spread evenly over 1-99). */
function scorer(pool: ProfileStats[], p: Priors) {
  const m = measures(p);
  const keys = Object.keys(m) as Key[];
  const values = Object.fromEntries(
    keys.map((k) => [k, pool.map(m[k]).filter((v): v is number => v !== undefined)]),
  ) as Record<Key, number[]>;
  const pct = (s: ProfileStats, key: Key) => {
    const v = m[key](s);
    return v === undefined ? undefined : percentile(v, values[key]);
  };
  const raw = (s: ProfileStats) =>
    Object.fromEntries(AXES.map((axis) => [axis, AXIS_SCORES[axis]((key) => pct(s, key))])) as Record<Axis, number>;
  const poolRaw = pool.map(raw);
  const byAxis = Object.fromEntries(AXES.map((axis) => [axis, poolRaw.map((r) => r[axis])])) as Record<Axis, number[]>;
  const cache = new Map<ProfileStats, Record<Axis, number>>();
  return {
    axes: (s: ProfileStats) => {
      let scores = cache.get(s);
      if (!scores) {
        const r = raw(s);
        scores = Object.fromEntries(AXES.map((axis) => [axis, percentile(r[axis], byAxis[axis])])) as Record<
          Axis,
          number
        >;
        cache.set(s, scores);
      }
      return scores;
    },
    pct,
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
 * Each type's shape: its six axes (scoring, shooting, efficiency, rebounding, defense, playmaking) against
 * its own average, from k-means over the 2024-25 rotation's league percentiles (seven clusters kept the
 * most players in the same one from the first half of the season to the second).
 */
const SHAPES: Record<Archetype, number[]> = {
  creator: [19, 9, -27, -25, -6, 30],
  scorer: [13, 30, 18, -24, -30, -7],
  shootingPlaymaker: [-24, 20, 12, -20, -4, 16],
  connector: [-20, -17, -17, 7, 26, 21],
  offensiveHub: [14, -11, -5, 22, -21, 2],
  twoWayFrontcourt: [2, 2, -3, 12, 17, -29],
  rimProtector: [-13, -43, 15, 36, 29, -23],
};
/** A second type is named when it is nearly as close as the first: within this many percentile points. */
const ALSO_WITHIN = 3;

/** The six axes against their own average: the shape apart from the level. */
const centered = (p: Record<Axis, number>) => {
  const v = AXES.map((a) => p[a]);
  const avg = v.reduce((a, b) => a + b, 0) / v.length;
  return v.map((x) => x - avg);
};

/** The types, closest first (root-mean-square distance in percentile points). */
export function closestTypes(p: Record<Axis, number>) {
  const v = centered(p);
  return Object.entries(SHAPES)
    .map(([type, shape]) => ({
      type: type as Archetype,
      distance: Math.sqrt(shape.reduce((sum, x, i) => sum + (v[i] - x) ** 2, 0) / AXES.length),
    }))
    .sort((a, b) => a.distance - b.distance);
}

/** The type six league percentiles describe, and a second one when the shape is nearly as close to it. */
export function archetype(p: Record<Axis, number>): { type: Archetype; also?: Archetype } {
  const [first, second] = closestTypes(p);
  return { type: first.type, also: second.distance - first.distance <= ALSO_WITHIN ? second.type : undefined };
}

/**
 * A player's profile against the season's rotation players, league-wide and at their position. `all` is
 * every player's entry, and `own` the player's entry in it (so whether they are in the pool is known).
 */
export function playerProfile(own: Entry, all: Entry[]): PlayerProfile | undefined {
  const pool = rotationPool(all);
  if (pool.length < MIN_POOL) return undefined;
  const stats = pool.map((e) => e.stats);
  const p = priors(stats);
  const league = scorer(stats, p);
  const leagueScores = league.axes(own.stats);

  const group = positionGroup(own.position);
  const peers = group ? pool.filter((e) => positionGroup(e.position) === group) : [];
  const position =
    group && peers.length >= MIN_POOL
      ? compare(
          scorer(
            peers.map((e) => e.stats),
            p,
          ).axes(own.stats),
          peers.length,
          group,
        )
      : undefined;

  // Overall: impact (Game Score a game) and all-round ability (the six axes) count half each, so neither a
  // high-minutes volume shooter nor an efficient bench specialist is mistaken for a star.
  const overall = (s: ProfileStats) => {
    const axes = league.axes(s);
    return (league.pct(s, "gameScore")! + mean(AXES.map((a) => axes[a]))) / 2;
  };
  const mine = overall(own.stats);
  const ahead = (among: ProfileStats[]) => 1 + among.filter((s) => s !== own.stats && overall(s) > mine).length;
  const place = ahead(stats);
  // A player short of the pool is ranked as one more in it.
  const extra = pool.includes(own) ? 0 : 1;
  const type = archetype(leagueScores);
  return {
    league: compare(leagueScores, pool.length),
    position,
    archetype: type.type,
    alsoType: type.also,
    rank: place,
    positionRank: position && {
      rank: ahead(peers.map((e) => e.stats)),
      n: peers.length + extra,
    },
    tier: tierOf(place),
    qualified: pool.includes(own),
  };
}
