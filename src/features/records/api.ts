import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import recordsData from "../../../data/nba-records.json";
import { seasonGames, syncSeason } from "@/features/boxscores/store";
import { dayIn, seasonEndYear } from "@/features/calendar/model";
import { dataset } from "@/lib/datasets";
import { getAllPlayersFetched, getCareerTotalsFetched, getSeasonGameLog, getTeams } from "@/lib/espn/client";
import { oldest } from "@/lib/freshness";
import type { BoxLine, BoxScore, StatLine } from "@/lib/nba/types";
import {
  datedPasses,
  milestones,
  type RecordGame,
  withLiveTotals,
  withSeasonGames,
  type Board,
  type CareerKey,
  type Leader,
  type LoggedGame,
  type Milestone,
  type Pass,
} from "./model";

export type SingleGameKey = "points" | "rebounds" | "assists" | "steals" | "blocks" | "threePointers";

export interface SingleGame extends RecordGame {
  active: boolean;
}

interface RawLeader extends Omit<Leader, "active"> {
  active?: boolean;
}
interface RawRecords {
  updated: string;
  career: Record<CareerKey, Omit<Board, "key" | "leaders"> & { leaders: RawLeader[] }>;
  singleGame: Record<
    SingleGameKey,
    { source: string; asOf?: string; games: (Omit<SingleGame, "active"> & { active?: boolean })[] }
  >;
}

/** The snapshot of the records, the freshest copy (src/lib/datasets.ts): Wikipedia's lists and ESPN's season stats. */
function snapshot() {
  return dataset("nba-records", recordsData, (file) => {
    const records = (file as { records?: RawRecords } | null)?.records;
    return records && typeof records.career === "object" && typeof records.singleGame === "object"
      ? records
      : undefined;
  });
}

/** Board order on the page, the user's list first: points, the other main stats, then the rest. */
export const CAREER_KEYS: CareerKey[] = [
  "points",
  "rebounds",
  "assists",
  "threePointers",
  "steals",
  "blocks",
  "doubleDoubles",
  "tripleDoubles",
  "turnovers",
  "fouls",
  "technicalFouls",
  "flagrantFouls",
];
export const SINGLE_GAME_KEYS: SingleGameKey[] = ["points", "rebounds", "assists", "threePointers", "steals", "blocks"];

/**
 * ESPN's live career total for a board. Technical fouls are left out: the board counts the playoffs too,
 * and ESPN's career line is the regular season only.
 */
function liveValue(key: CareerKey, totals: StatLine): number | undefined {
  if (key === "technicalFouls") return undefined;
  const raw = key === "threePointers" ? totals.threePointers?.split("-")[0] : totals[key];
  const n = Number(raw?.replaceAll(",", ""));
  return Number.isFinite(n) ? n : undefined;
}

/** What a board's numbers come from and when they were read (ISO). */
export interface RecordSources {
  /** Active players' totals, from ESPN: the oldest of their reads. */
  liveAt?: string;
  /** The snapshot everyone else's numbers come from (Wikipedia, and ESPN's season stats for two boards). */
  snapshotAt?: string;
  /** The latest scheduled refresh of the snapshot failed. */
  snapshotFailed: boolean;
  /** When this season's box scores were last checked for new single-game records. */
  gamesCheckedAt?: string;
}

export interface Records {
  sources: RecordSources;
  career: Board[];
  /** Whom active players have passed this season, newest first, each with the game it happened in. */
  passes: Pass[];
  /** Whom they are close to passing next. */
  next: Milestone[];
  /** The season those are about, by end year, e.g. 2027 for 2026-27. */
  season: number;
  singleGame: { key: SingleGameKey; source: string; games: SingleGame[] }[];
}

/**
 * The all-time boards with active players' totals kept current from ESPN, whom they have passed this season
 * and are close to passing, and single-game records. "Active" means on an NBA roster today.
 * `today` is `YYYY-MM-DD`.
 */
export async function getRecords(today: string): Promise<Records> {
  const season = seasonEndYear(today);
  // Outside the cache (it saves new box scores after the response); its stamp keys the cached records.
  const games = await syncSeason(season, 2, true, { name: `records:${season}`, run: () => getRecords(today) }).catch(
    (error: unknown) => {
      console.error("Records: checking this season's box scores failed", error);
      return undefined;
    },
  );
  const records = await seasonRecords(season, games?.stamp ?? "none");
  return { ...records, sources: { ...records.sources, gamesCheckedAt: games?.checkedAt } };
}

/** What a box score line adds to a single-game board. */
const GAME_STAT: Record<SingleGameKey, keyof BoxLine> = {
  points: "pts",
  rebounds: "reb",
  assists: "ast",
  steals: "stl",
  blocks: "blk",
  threePointers: "tpm",
};

/** Every player's line in this season's games, as single-game entries for one stat (team names as ESPN has them). */
function seasonLines(games: BoxScore[], key: SingleGameKey, teamName: (id: string) => string | undefined) {
  return games.flatMap((g) =>
    g.teams.flatMap((team, i) =>
      team.players.map((p): RecordGame => ({
        espnId: p.id,
        name: p.name,
        value: p[GAME_STAT[key]],
        // Games are dated where the league dates them, US Eastern, as Wikipedia does.
        date: dayIn(g.date, "America/New_York"),
        team: teamName(team.id),
        opponent: teamName(g.teams[1 - i].id),
      })),
    ),
  );
}

/**
 * The records for a season (by end year), kept in the shared cache as a whole: working them out reads about
 * 90 players' career totals and game logs from ESPN, which a new serverless instance would otherwise repeat.
 * Refreshed hourly, like the totals it is built from, and whenever new box scores are saved (`gamesStamp`).
 */
async function seasonRecords(season: number, gamesStamp: string): Promise<Records> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag("records");
  void gamesStamp; // Only keys the entry: newly saved box scores make a new one.
  const [roster, saved, teams] = await Promise.all([getAllPlayersFetched(), snapshot(), getTeams()]);
  const records = saved.data;
  const current = new Set(roster.data.map((p) => p.id));
  const isActive = (entry: { espnId?: string; active?: boolean }) =>
    entry.espnId ? current.has(entry.espnId) : Boolean(entry.active);
  const snapshots: Board[] = CAREER_KEYS.filter((key) => records.career[key]).map((key) => ({
    ...records.career[key],
    key,
    leaders: records.career[key].leaders.map((l) => ({ ...l, active: isActive(l) })),
  }));
  const activeIds = [
    ...new Set(snapshots.flatMap((b) => b.leaders.filter((l) => l.active && l.espnId)).map((l) => l.espnId!)),
  ];
  const reads = await Promise.all(
    activeIds.map(async (id) => [id, await getCareerTotalsFetched(id, season).catch(() => undefined)] as const),
  );
  const totals = new Map(reads.map(([id, read]) => [id, read?.data]));
  // The oldest read, so the stamp never overstates how fresh the live totals are.
  const liveAt = oldest(roster.fetchedAt, ...reads.map(([, read]) => read?.fetchedAt));
  const found = snapshots.map((board) => {
    const live = new Map<string, number>();
    const games = new Map<string, number>();
    const start = new Map<string, number>();
    for (const [id, line] of totals) {
      const now = line?.career && liveValue(board.key, line.career);
      if (now === undefined) continue;
      live.set(id, now);
      const played = Number(line?.career?.gamesPlayed?.replaceAll(",", ""));
      if (Number.isFinite(played)) games.set(id, played);
      start.set(id, now - ((line?.season && liveValue(board.key, line.season)) ?? 0));
    }
    // The board as it stood when the season began: active players' totals without this season's.
    const atStart: Board = {
      ...board,
      leaders: board.leaders
        .map((l) => (l.espnId && start.has(l.espnId) ? { ...l, total: start.get(l.espnId)! } : l))
        .sort((a, b) => b.total - a.total),
    };
    const now = withLiveTotals(board, live, games);
    return { board: now, ...milestones(atStart, now) };
  });
  const passed = found.flatMap((f) => f.passed);
  // Game logs of everyone in a pass who is still playing: the passer's, and the other's when they score too.
  const logged = [
    ...new Set(passed.flatMap((m) => [m.player, m.other]).flatMap((l) => (l.active && l.espnId ? [l.espnId] : []))),
  ];
  const logs = new Map<string, LoggedGame[]>(
    await Promise.all(logged.map(async (id) => [id, await getSeasonGameLog(id).catch(() => [])] as const)),
  );
  // This season's games, for single-game records set since the snapshot.
  const played = await seasonGames(season, 2).catch((error: unknown) => {
    console.error("Records: reading this season's box scores failed", error);
    return [];
  });
  const teamName = (id: string) => teams.find((x) => x.id === id)?.name;
  return {
    sources: { liveAt, snapshotAt: saved.fetchedAt, snapshotFailed: saved.failed },
    season,
    career: found.map((f) => f.board),
    passes: datedPasses(passed, logs, CAREER_KEYS),
    next: found
      .flatMap((f) => f.next)
      .sort((a, b) => CAREER_KEYS.indexOf(a.key) - CAREER_KEYS.indexOf(b.key) || a.rank - b.rank),
    singleGame: SINGLE_GAME_KEYS.filter((key) => records.singleGame[key]).map((key) => ({
      key,
      source: records.singleGame[key].source,
      games: withSeasonGames<RecordGame>(records.singleGame[key].games, seasonLines(played, key, teamName)).map(
        (g) => ({ ...g, active: isActive(g) }),
      ),
    })),
  };
}
