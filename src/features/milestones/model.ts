/**
 * Milestones and records for the players in one game: career round numbers, all-time ranks, streaks and season
 * and career highs, before the game (what is within reach) and while it is played (what was reached, tied or
 * broken). Pure functions over ESPN's numbers, unit tested in tests/unit/milestones-model.test.ts; the reads are
 * in ./api.ts.
 *
 * Every number here is the regular season's, as ESPN's career and season stats and the all-time lists count it:
 * playoff games, the play-in, the NBA Cup final and All-Star games are never added in.
 */
import type { StatLine } from "@/lib/nba/types";

const STATS = ["pts", "reb", "ast", "tpm", "stl", "blk"] as const;
export type Stat = (typeof STATS)[number];
/** A career count: the six stats and games played. */
export type CareerStat = Stat | "gp";
const CAREER_STATS: CareerStat[] = [...STATS, "gp"];

type Line = Record<Stat, number>;
type Totals = Record<CareerStat, number>;

/** One game of his, as the milestones count it. */
interface CountedGame {
  gameId: string;
  /** ISO tip-off. */
  date: string;
  /** The opponent's abbreviation, and its ESPN id and full name when the log has them. */
  opponent?: string;
  opponentId?: string;
  opponentName?: string;
  line: Line;
}

/** A game log entry as ESPN's adapter gives it (src/lib/espn), before it is read into a line. */
export interface LogEntry {
  gameId: string;
  date: string;
  note?: string;
  opponent: { id?: string; abbreviation: string; name?: string };
  stats: StatLine;
}

const number = (value: string | undefined) => {
  const n = Number(value?.split("-")[0].replaceAll(",", ""));
  return Number.isFinite(n) ? n : undefined;
};

/** A stat line's six counts ("6-13" threes -> 6), or undefined when one is missing. */
function lineOf(stats: StatLine): Line | undefined {
  const values = {
    pts: number(stats.points),
    reb: number(stats.rebounds),
    ast: number(stats.assists),
    tpm: number(stats.threePointers),
    stl: number(stats.steals),
    blk: number(stats.blocks),
  };
  return Object.values(values).every((v) => v !== undefined) ? (values as Line) : undefined;
}

/**
 * Whether a regular-season game counts in ESPN's season stats (and the NBA's): the NBA Cup final is listed among
 * the regular season's games but counts in no stats. (All-Star games are already left out by the adapter.)
 */
export function countsInStats(game: { note?: string }): boolean {
  return !(game.note && /cup/i.test(game.note) && /championship|\bfinal\b/i.test(game.note));
}

/** The counted games of a game log, newest first. */
function countedGames(log: LogEntry[]): CountedGame[] {
  return log
    .filter(countsInStats)
    .flatMap((g) => {
      const line = lineOf(g.stats);
      return line
        ? [
            {
              gameId: g.gameId,
              date: g.date,
              opponent: g.opponent.abbreviation,
              opponentId: g.opponent.id,
              opponentName: g.opponent.name,
              line,
            },
          ]
        : [];
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

const zero = (): Totals => ({ pts: 0, reb: 0, ast: 0, tpm: 0, stl: 0, blk: 0, gp: 0 });

/** ESPN's totals line (career or a season) as counts; missing numbers count as 0. */
function totalsOf(stats: StatLine | undefined): Totals {
  const line = stats ?? {};
  return {
    pts: number(line.points) ?? 0,
    reb: number(line.rebounds) ?? 0,
    ast: number(line.assists) ?? 0,
    tpm: number(line.threePointers) ?? 0,
    stl: number(line.steals) ?? 0,
    blk: number(line.blocks) ?? 0,
    gp: number(line.gamesPlayed) ?? 0,
  };
}

function sum(games: CountedGame[]): Totals {
  const total = zero();
  for (const g of games) {
    for (const s of STATS) total[s] += g.line[s];
    total.gp += 1;
  }
  return total;
}

/** A single-game best: the value, and the first game he reached it in, with how many games he has. */
export interface High {
  value: number;
  gameId: string;
  date: string;
  /** The opponent's abbreviation, and its ESPN id and full name when known: the page names it in its language. */
  opponent?: string;
  opponentId?: string;
  opponentName?: string;
  /** Games with exactly this value. */
  times: number;
}

function highs(games: CountedGame[]): Partial<Record<Stat, High>> {
  const best: Partial<Record<Stat, High>> = {};
  // Oldest first, so each high keeps the first game it was reached in.
  for (const g of [...games].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const s of STATS) {
      const now = best[s];
      if (!now || g.line[s] > now.value)
        best[s] = {
          value: g.line[s],
          gameId: g.gameId,
          date: g.date,
          opponent: g.opponent,
          opponentId: g.opponentId,
          opponentName: g.opponentName,
          times: 1,
        };
      else if (g.line[s] === now.value) now.times += 1;
    }
  }
  return best;
}

const STREAKS = ["pts10", "pts20", "pts30", "reb10", "ast10", "dd", "td", "tpm1", "tpm3"] as const;
export type StreakKey = (typeof STREAKS)[number];

/** How many a game needs for each streak (double- and triple-doubles count points, rebounds, assists, steals and blocks). */
const STREAK_NEEDS: Record<StreakKey, (line: Line) => boolean> = {
  pts10: (l) => l.pts >= 10,
  pts20: (l) => l.pts >= 20,
  pts30: (l) => l.pts >= 30,
  reb10: (l) => l.reb >= 10,
  ast10: (l) => l.ast >= 10,
  dd: (l) => tens(l) >= 2,
  td: (l) => tens(l) >= 3,
  tpm1: (l) => l.tpm >= 1,
  tpm3: (l) => l.tpm >= 3,
};
const tens = (l: Line) => [l.pts, l.reb, l.ast, l.stl, l.blk].filter((v) => v >= 10).length;

/** The one stat a streak counts, and how many it needs, for "N more tonight keeps it going". */
export const STREAK_STAT: Partial<Record<StreakKey, { stat: Stat; needs: number }>> = {
  pts10: { stat: "pts", needs: 10 },
  pts20: { stat: "pts", needs: 20 },
  pts30: { stat: "pts", needs: 30 },
  reb10: { stat: "reb", needs: 10 },
  ast10: { stat: "ast", needs: 10 },
  tpm1: { stat: "tpm", needs: 1 },
  tpm3: { stat: "tpm", needs: 3 },
};

/**
 * The shortest streak worth a mention: a reporter says "five straight 20-point games", not "two". Scoring in
 * double figures or making a three are everyday for a starter, so only long runs of them count.
 */
const STREAK_MIN: Record<StreakKey, number> = {
  pts10: 30,
  pts20: 5,
  pts30: 3,
  reb10: 5,
  ast10: 4,
  dd: 5,
  td: 3,
  tpm1: 20,
  tpm3: 5,
};

export interface Streak {
  key: StreakKey;
  /** Straight games he played, the newest back, that met it. */
  length: number;
  /** It reaches back to the oldest game that could be read: it may be longer. */
  atLeast: boolean;
}

/**
 * Active streaks over his games, newest first. Only games he played count (a game he missed doesn't end a
 * streak, as the league counts them), and a streak runs across seasons. `complete` says the games reach back to
 * his first (else a streak that runs to the end is "at least").
 */
function streaks(games: CountedGame[], complete: boolean): Streak[] {
  return STREAKS.flatMap((key) => {
    let length = 0;
    while (length < games.length && STREAK_NEEDS[key](games[length].line)) length++;
    return length >= STREAK_MIN[key] ? [{ key, length, atLeast: length === games.length && !complete }] : [];
  });
}

/** Games the "within reach" rule reads: his last 10. */
const FORM_GAMES = 10;
/** Fewer than this and his recent games say too little: his career average stands in, without a best. */
const FORM_MIN_GAMES = 3;

/**
 * What he does in a game lately, for the "within reach" rule: his average and best over his last 10 games
 * (reaching back into last season when this one has fewer), or his career average when he has played fewer
 * than 3 games in that time (a rookie, or back from a long injury), with no best.
 */
export interface Form {
  basis: "recent" | "career";
  games: number;
  /** The last 10 reach back into last season. */
  spansSeasons: boolean;
  avg: Line;
  max?: Line;
}

function formOf(games: CountedGame[], seasonGames: number, career: Totals): Form | undefined {
  const recent = games.slice(0, FORM_GAMES);
  if (recent.length >= FORM_MIN_GAMES) {
    const avg = {} as Line;
    const max = {} as Line;
    for (const s of STATS) {
      avg[s] = recent.reduce((total, g) => total + g.line[s], 0) / recent.length;
      max[s] = Math.max(...recent.map((g) => g.line[s]));
    }
    return { basis: "recent", games: recent.length, spansSeasons: recent.length > seasonGames, avg, max };
  }
  if (career.gp < FORM_MIN_GAMES) return undefined;
  const avg = {} as Line;
  for (const s of STATS) avg[s] = career[s] / career.gp;
  return { basis: "career", games: career.gp, spansSeasons: false, avg };
}

/**
 * Whether ESPN's season totals agree with its game log. ESPN's stats lag the game log by a game or two after a
 * game (they were a game behind on the morning of January 2, 2027): `lag` is how many of his newest logged games
 * the totals don't count yet. `ok` is whether the rest add up to the totals exactly; when they don't, the
 * numbers are shown with a warning to check them.
 */
interface Check {
  lag: number;
  ok: boolean;
}

function check(log: CountedGame[], season: Totals): Check {
  const lag = log.length - season.gp;
  if (lag < 0) return { lag: 0, ok: false };
  const counted = sum(log.slice(lag));
  return { lag, ok: STATS.every((s) => counted[s] === season[s]) };
}

/**
 * The check for this season, over the games other than this one (while it is played ESPN's totals can't count
 * it); once ESPN's totals have counted this game too (after the final), over all of them.
 */
function checkSeason(logged: CountedGame[], gameId: string, season: Totals): Check {
  const others = check(
    logged.filter((g) => g.gameId !== gameId),
    season,
  );
  if (others.ok || !logged.some((g) => g.gameId === gameId)) return others;
  const all = check(logged, season);
  return all.ok ? all : others;
}

/** Where a player stands as a game starts: everything the milestones of that game are measured from. */
export interface Baseline {
  playerId: string;
  /** Regular-season career totals before this game. */
  career: Totals;
  /** ESPN's career totals through last season, the first part of `career`. */
  before: Totals;
  /** This season's games before this one, added up from the game log: the second part. */
  season: Totals;
  /** Whether ESPN's season totals agree with the game log. */
  check: Check;
  /** Single-game highs, this season's and his career's (regular season). */
  highs: { season: Partial<Record<Stat, High>>; career: Partial<Record<Stat, High>> };
  /**
   * Every earlier season's game log was read, and each has as many games as ESPN's season totals: career highs
   * and streaks are complete. When not, the career high is "at least" and the page says so.
   */
  complete: boolean;
  streaks: Streak[];
  form?: Form;
}

/**
 * A player's baseline for a game from ESPN: career totals, each season's totals and game logs. The career total
 * before the game is ESPN's total through last season (career less this season, both from ESPN's stats) plus
 * this season's games before this one from the game log, so a game ESPN's totals don't count yet is still added,
 * and this game is never counted twice, however far ESPN's totals have got.
 *
 * - `career`, `seasons`: ESPN's career and per-season totals (undefined when the player has none yet: a rookie).
 * - `current`: this season's regular-season game log; `past`: earlier seasons' by end year (undefined = not read).
 */
export function buildBaseline(input: {
  playerId: string;
  gameId: string;
  /** The game's tip-off (ISO): only games before it count. */
  gameDate: string;
  seasonYear: number;
  career?: StatLine;
  seasons: { seasonYear: number; stats: StatLine }[];
  current: LogEntry[];
  past: Map<number, LogEntry[] | undefined>;
}): Baseline {
  const careerTotals = totalsOf(input.career);
  const seasonTotals = totalsOf(input.seasons.find((s) => s.seasonYear === input.seasonYear)?.stats);
  const before = zero();
  for (const s of CAREER_STATS) before[s] = careerTotals[s] - seasonTotals[s];
  const logged = countedGames(input.current);
  const thisSeason = logged.filter((g) => g.gameId !== input.gameId && g.date < input.gameDate);
  const season = sum(thisSeason);
  const career = zero();
  for (const s of CAREER_STATS) career[s] = before[s] + season[s];

  // Earlier seasons, newest first, as far back as each could be read.
  const earlier = input.seasons
    .filter((s) => s.seasonYear < input.seasonYear && totalsOf(s.stats).gp > 0)
    .sort((a, b) => b.seasonYear - a.seasonYear);
  let complete = true;
  const pastGames: CountedGame[] = [];
  // Streaks count back only through seasons whose logs are whole: a game missing from ESPN's log (older seasons
  // lack a few) could have ended one. They stop at the first season that isn't, as "at least".
  const unbroken = [...thisSeason];
  let whole = true;
  for (const s of earlier) {
    const log = input.past.get(s.seasonYear);
    const games = log ? countedGames(log) : undefined;
    const full = Boolean(games && games.length === totalsOf(s.stats).gp);
    if (!full) complete = false;
    if (games) pastGames.push(...games);
    if (whole && full) unbroken.push(...games!);
    else whole = false;
  }
  const all = [...thisSeason, ...pastGames];
  return {
    playerId: input.playerId,
    career,
    before,
    season,
    check: checkSeason(logged, input.gameId, seasonTotals),
    highs: { season: highs(thisSeason), career: highs(all) },
    complete,
    streaks: streaks(unbroken, whole),
    form: formOf(all, thisSeason.length, career),
  };
}

/** Round numbers worth a mention: every 1,000 points, rebounds and assists, every 100 of the rest. */
const STEP: Record<CareerStat, number> = {
  pts: 1000,
  reb: 1000,
  ast: 1000,
  tpm: 100,
  stl: 100,
  blk: 100,
  gp: 100,
};

/** The next round number above a total. */
export const nextRound = (stat: CareerStat, total: number) => (Math.floor(total / STEP[stat]) + 1) * STEP[stat];

/**
 * The lowest single-game value a high is worth a mention at: "a season-high 2 blocks" is not a story. Below it,
 * highs are neither listed before the game nor flagged during it.
 */
const HIGH_FLOOR: Record<Stat, number> = { pts: 20, reb: 10, ast: 8, tpm: 4, stl: 4, blk: 4 };

/**
 * Within reach, the rule: a number is within reach in this game when he has had at least that many in one of his
 * last 10 games ("possible"), and "likely" when his average over them is at least that. Under 3 recent games his
 * career average decides, and only "likely" applies. Games played are within reach when he isn't ruled out.
 */
export type Reach = "likely" | "possible";

export function reachOf(needed: number, stat: Stat, form: Form | undefined): Reach | undefined {
  if (!form) return undefined;
  if (needed <= form.avg[stat]) return "likely";
  if (form.max && needed <= form.max[stat]) return "possible";
  return undefined;
}

/** An all-time list's entry, as the records pages keep it (src/features/records). */
interface BoardLeader {
  espnId?: string;
  name: string;
  /** The site's Chinese name, when it has one. */
  zh?: string;
  total: number;
  active: boolean;
}

/** An all-time list for one of the six stats. */
export interface RankBoard {
  stat: Stat;
  /** Where the list comes from: a Wikipedia page title, or "ESPN" for one added up from ESPN. */
  source: string;
  /** `YYYY-MM-DD`. */
  asOf?: string;
  /** For a list added up from ESPN: the season (end year) it counts from. */
  since?: number;
  leaders: BoardLeader[];
}

/** The rank a total has on a list of others: one more than those strictly above it. */
const rankAt = (total: number, others: BoardLeader[]) => 1 + others.filter((l) => l.total > total).length;

/** Those a total could pass on a list: the others at or above it, the nearest first. */
function ahead(board: RankBoard, playerId: string, total: number) {
  const others = board.leaders.filter((l) => l.espnId !== playerId);
  return {
    others,
    ahead: others.filter((l) => l.total >= total).sort((a, b) => a.total - b.total),
  };
}

export type Item =
  | {
      kind: "threshold";
      playerId: string;
      stat: CareerStat;
      total: number;
      target: number;
      needed: number;
      reach: Reach;
    }
  | {
      kind: "rank";
      playerId: string;
      stat: Stat;
      total: number;
      other: BoardLeader;
      /** The rank passing them takes him to. */
      rank: number;
      /** To pass them; one fewer ties. */
      needed: number;
      reach: Reach;
      board: Pick<RankBoard, "source" | "asOf">;
    }
  | { kind: "streak"; playerId: string; streak: Streak; reach?: Reach }
  | { kind: "high"; playerId: string; stat: Stat; scope: "season" | "career"; high: High; reach: Reach };

/** How the list orders items: the kind, then the stat. */
const KIND_ORDER = { rank: 0, threshold: 1, high: 2, streak: 3 };
const STAT_ORDER: CareerStat[] = ["pts", "reb", "ast", "tpm", "stl", "blk", "gp"];
const statOf = (item: Item) => (item.kind === "streak" ? "pts" : item.stat);

/**
 * What is within reach for a player in this game (see `reachOf`): the next round number of each career count,
 * the all-time ranks he could pass, the active streaks he could keep going, and his season and career highs he
 * could match. `out` is true when he is listed out, and nothing is within reach.
 */
export function pregameItems(baseline: Baseline, boards: RankBoard[], out = false): Item[] {
  if (out) return [];
  const { playerId, career, form } = baseline;
  const items: Item[] = [];
  for (const stat of CAREER_STATS) {
    const target = nextRound(stat, career[stat]);
    const needed = target - career[stat];
    const reach = stat === "gp" ? (needed === 1 ? "likely" : undefined) : reachOf(needed, stat, form);
    // A total of 0 isn't a career yet: his first point is not a milestone anyone quotes.
    if (reach && career[stat] > 0)
      items.push({ kind: "threshold", playerId, stat, total: career[stat], target, needed, reach });
  }
  for (const board of boards) {
    const total = career[board.stat];
    const { others, ahead: above } = ahead(board, playerId, total);
    for (const other of above) {
      const needed = other.total - total + 1;
      const reach = reachOf(needed, board.stat, form);
      if (!reach) break;
      items.push({
        kind: "rank",
        playerId,
        stat: board.stat,
        total,
        other,
        rank: rankAt(other.total + 1, others),
        needed,
        reach,
        board: { source: board.source, asOf: board.asOf },
      });
    }
  }
  for (const streak of baseline.streaks) {
    const need = STREAK_STAT[streak.key];
    items.push({ kind: "streak", playerId, streak, reach: need && reachOf(need.needs, need.stat, form) });
  }
  // Career highs only: a season high is within reach whenever he set it lately, which is most players most weeks.
  // During the game a season high tied or broken is still flagged (`liveAlerts`).
  for (const stat of STATS) {
    const high = baseline.highs.career[stat];
    const reach = high && high.value >= HIGH_FLOOR[stat] ? reachOf(high.value, stat, form) : undefined;
    if (high && reach) items.push({ kind: "high", playerId, stat, scope: "career", high, reach });
  }
  return items.sort(
    (a, b) =>
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      STAT_ORDER.indexOf(statOf(a)) - STAT_ORDER.indexOf(statOf(b)) ||
      (a.kind === "rank" && b.kind === "rank" ? a.needed - b.needed : 0),
  );
}

/** A player's line in the game being played, as far as the milestones read it. */
export interface LiveLine extends Line {
  min: number;
}

export type AlertStatus = "reached" | "passed" | "tied" | "broken" | "extended" | "ended" | "near";

export type Alert =
  | {
      kind: "threshold";
      status: "reached" | "near";
      playerId: string;
      stat: CareerStat;
      tonight: number;
      total: number;
      target: number;
      needed: number;
    }
  | {
      kind: "rank";
      status: "passed" | "tied" | "near";
      playerId: string;
      stat: Stat;
      tonight: number;
      total: number;
      other: BoardLeader;
      rank: number;
      needed: number;
      board: Pick<RankBoard, "source" | "asOf">;
    }
  | {
      kind: "high";
      status: "broken" | "tied" | "near";
      playerId: string;
      stat: Stat;
      scope: "season" | "career";
      tonight: number;
      high: High;
      /** For a career high: it is this season's best too. */
      alsoSeason?: boolean;
      needed: number;
      complete: boolean;
    }
  | {
      kind: "streak";
      status: "extended" | "ended" | "near";
      playerId: string;
      streak: Streak;
      tonight: number;
      /** For a streak of one stat, how many more keep it going. */
      needed?: number;
    };

/**
 * How close is close, during the game, for a number he wasn't expected to reach: a few points, a rebound or an
 * assist or two, one of the rest. Items within reach before the game are always followed.
 */
const NEAR: Record<CareerStat, number> = { pts: 10, reb: 3, ast: 3, tpm: 2, stl: 1, blk: 1, gp: 0 };
const NEAR_HIGH: Record<Stat, number> = { pts: 5, reb: 2, ast: 2, tpm: 1, stl: 1, blk: 1 };

const ALERT_ORDER: Record<AlertStatus, number> = {
  broken: 0,
  reached: 1,
  passed: 2,
  tied: 3,
  extended: 4,
  ended: 5,
  near: 6,
};
const SCOPE_ORDER = { career: 0, season: 1 };

/**
 * What his line in the game so far means: round numbers reached, all-time names passed or tied, highs tied or
 * broken, streaks kept going or ended (at the final), and what is close (while the game is on). Recomputed from
 * the whole line at every check, so a corrected box score corrects the alerts.
 */
export function liveAlerts(
  baseline: Baseline,
  line: LiveLine,
  state: "pre" | "in" | "post",
  boards: RankBoard[],
): Alert[] {
  const played = line.min > 0 || STATS.some((s) => line[s] > 0);
  if (state === "pre" || !played) return [];
  const { playerId, career } = baseline;
  const followed = new Set(
    pregameItems(baseline, boards).map((i) =>
      i.kind === "streak"
        ? `streak:${i.streak.key}`
        : i.kind === "rank"
          ? `rank:${i.stat}:${i.other.name}`
          : `${i.kind}:${i.stat}`,
    ),
  );
  const on = state === "in";
  const alerts: Alert[] = [];
  const tonightOf = (stat: CareerStat) => (stat === "gp" ? 1 : line[stat]);

  for (const stat of CAREER_STATS) {
    const before = career[stat];
    const now = before + tonightOf(stat);
    const target = nextRound(stat, before);
    if (before === 0) continue;
    if (now >= target) {
      // The highest round number passed tonight.
      const reached = Math.floor(now / STEP[stat]) * STEP[stat];
      alerts.push({
        kind: "threshold",
        status: "reached",
        playerId,
        stat,
        tonight: tonightOf(stat),
        total: now,
        target: reached,
        needed: 0,
      });
    } else if (on && stat !== "gp" && (followed.has(`threshold:${stat}`) || target - now <= NEAR[stat])) {
      alerts.push({
        kind: "threshold",
        status: "near",
        playerId,
        stat,
        tonight: line[stat],
        total: now,
        target,
        needed: target - now,
      });
    }
  }

  for (const board of boards) {
    const before = career[board.stat];
    const now = before + line[board.stat];
    const { others, ahead: above } = ahead(board, playerId, before);
    for (const other of above) {
      const common = {
        playerId,
        stat: board.stat,
        tonight: line[board.stat],
        total: now,
        other,
        board: { source: board.source, asOf: board.asOf },
      };
      // Someone he was already level with before the game is "passed" only once he goes above.
      if (now > other.total)
        alerts.push({ ...common, kind: "rank", status: "passed", rank: rankAt(now, others), needed: 0 });
      else if (now === other.total && before < other.total)
        alerts.push({ ...common, kind: "rank", status: "tied", rank: rankAt(now, others), needed: 1 });
      else {
        const needed = other.total - now + 1;
        if (on && (followed.has(`rank:${board.stat}:${other.name}`) || needed <= NEAR[board.stat]))
          alerts.push({ ...common, kind: "rank", status: "near", rank: rankAt(other.total + 1, others), needed });
        break;
      }
    }
  }

  for (const stat of STATS) {
    const tonight = line[stat];
    const careerHigh = baseline.highs.career[stat];
    const seasonHigh = baseline.highs.season[stat];
    const status = (high: High | undefined) =>
      !high || tonight < HIGH_FLOOR[stat]
        ? undefined
        : tonight > high.value
          ? "broken"
          : tonight === high.value
            ? "tied"
            : undefined;
    const near = (high: High | undefined) =>
      on && high && high.value >= HIGH_FLOOR[stat] && tonight < high.value && high.value - tonight <= NEAR_HIGH[stat];
    const career = { kind: "high" as const, playerId, stat, tonight, complete: baseline.complete };
    const atCareer = status(careerHigh);
    if (careerHigh && atCareer) {
      // A career high broken is this season's best too; one tied is at least level with it.
      alerts.push({
        ...career,
        scope: "career",
        high: careerHigh,
        status: atCareer,
        needed: atCareer === "broken" ? 0 : 1,
        ...(atCareer === "broken" && { alsoSeason: true }),
      });
      continue;
    }
    const atSeason = status(seasonHigh);
    if (seasonHigh && atSeason)
      alerts.push({
        ...career,
        scope: "season",
        high: seasonHigh,
        complete: true,
        status: atSeason,
        needed: atSeason === "broken" ? 0 : 1,
      });
    // Close to the career high; else to this season's, unless that is the career high (followed as that).
    if (careerHigh && near(careerHigh))
      alerts.push({ ...career, scope: "career", high: careerHigh, status: "near", needed: careerHigh.value - tonight });
    else if (!atSeason && seasonHigh && near(seasonHigh) && careerHigh?.value !== seasonHigh.value)
      alerts.push({
        ...career,
        scope: "season",
        high: seasonHigh,
        complete: true,
        status: "near",
        needed: seasonHigh.value - tonight,
      });
  }

  for (const streak of baseline.streaks) {
    const need = STREAK_STAT[streak.key];
    const tonight = need ? line[need.stat] : 0;
    if (STREAK_NEEDS[streak.key](line))
      alerts.push({
        kind: "streak",
        status: "extended",
        playerId,
        streak: { ...streak, length: streak.length + 1 },
        tonight,
      });
    else if (state === "post") alerts.push({ kind: "streak", status: "ended", playerId, streak, tonight });
    else
      alerts.push({ kind: "streak", status: "near", playerId, streak, tonight, needed: need && need.needs - tonight });
  }

  return alerts.sort(
    (a, b) =>
      ALERT_ORDER[a.status] - ALERT_ORDER[b.status] ||
      (a.kind === "high" && b.kind === "high" ? SCOPE_ORDER[a.scope] - SCOPE_ORDER[b.scope] : 0) ||
      STAT_ORDER.indexOf(a.kind === "streak" ? "pts" : a.stat) -
        STAT_ORDER.indexOf(b.kind === "streak" ? "pts" : b.stat),
  );
}
