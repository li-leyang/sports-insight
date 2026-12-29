import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import recordsData from "../../../data/nba-records.json";
import { seasonEndYear } from "@/features/calendar/model";
import { getAllPlayers, getCareerTotals, getSeasonGameLog } from "@/lib/espn/client";
import type { StatLine } from "@/lib/nba/types";
import {
  datedPasses,
  milestones,
  withLiveTotals,
  type Board,
  type CareerKey,
  type Leader,
  type LoggedGame,
  type Milestone,
  type Pass,
} from "./model";

export type SingleGameKey = "points" | "rebounds" | "assists" | "steals" | "blocks" | "threePointers";

export interface SingleGame {
  espnId?: string;
  name: string;
  value: number;
  /** `YYYY-MM-DD`. */
  date?: string;
  /** Team names at the time, e.g. "Philadelphia Warriors". */
  team?: string;
  opponent?: string;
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

const records = recordsData.records as unknown as RawRecords;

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

export interface Records {
  /** When the snapshot was last synced, `YYYY-MM-DD`. */
  updated: string;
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
  return seasonRecords(seasonEndYear(today));
}

/**
 * The records for a season (by end year), kept in the shared cache as a whole: working them out reads about
 * 90 players' career totals and game logs from ESPN, which a new serverless instance would otherwise repeat.
 * Refreshed hourly, like the totals it is built from.
 */
async function seasonRecords(season: number): Promise<Records> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag("records");
  const current = new Set((await getAllPlayers()).map((p) => p.id));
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
  const totals = new Map(
    await Promise.all(
      activeIds.map(async (id) => [id, await getCareerTotals(id, season).catch(() => undefined)] as const),
    ),
  );
  const found = snapshots.map((board) => {
    const live = new Map<string, number>();
    const start = new Map<string, number>();
    for (const [id, line] of totals) {
      const now = line?.career && liveValue(board.key, line.career);
      if (now === undefined) continue;
      live.set(id, now);
      start.set(id, now - ((line?.season && liveValue(board.key, line.season)) ?? 0));
    }
    // The board as it stood when the season began: active players' totals without this season's.
    const atStart: Board = {
      ...board,
      leaders: board.leaders
        .map((l) => (l.espnId && start.has(l.espnId) ? { ...l, total: start.get(l.espnId)! } : l))
        .sort((a, b) => b.total - a.total),
    };
    const now = withLiveTotals(board, live);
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
  return {
    updated: records.updated,
    season,
    career: found.map((f) => f.board),
    passes: datedPasses(passed, logs, CAREER_KEYS),
    next: found
      .flatMap((f) => f.next)
      .sort((a, b) => CAREER_KEYS.indexOf(a.key) - CAREER_KEYS.indexOf(b.key) || a.rank - b.rank),
    singleGame: SINGLE_GAME_KEYS.filter((key) => records.singleGame[key]).map((key) => ({
      key,
      source: records.singleGame[key].source,
      games: records.singleGame[key].games.map((g) => ({ ...g, active: isActive(g) })),
    })),
  };
}
