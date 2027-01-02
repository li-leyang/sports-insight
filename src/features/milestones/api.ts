import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { dayIn, seasonEndYear } from "@/features/calendar/model";
import { getRecords } from "@/features/records/api";
import type { CareerKey } from "@/features/records/model";
import { playerZhName } from "@/i18n/player-names";
import {
  getCareerSeasonsFetched,
  getPastSeasonGameLog,
  getRosterFetched,
  getSeasonDates,
  getSeasonGameLogFetched,
} from "@/lib/espn/client";
import { type Fetched, oldest } from "@/lib/freshness";
import type { Game, LiveGame, PlayerGame, PlayerSummary } from "@/lib/nba/types";
import {
  type Alert,
  type Baseline,
  buildBaseline,
  type Item,
  liveAlerts,
  pregameItems,
  type RankBoard,
  type Stat,
} from "./model";

/** A player as the milestone lists show him: names in both languages, resolved on the server. */
interface MilestonePlayer {
  id: string;
  name: string;
  zh?: string;
  teamId: string;
  headshot?: string;
  /** ESPN's injury status ("Out", "Day-To-Day"), when listed. */
  injury?: string;
}

/** Why a game's milestones aren't counted: ESPN's career and season numbers are the regular season's only. */
type NotCounted = "preseason" | "playIn" | "playoffs" | "cupFinal";

/** Where the all-time lists come from, for the basis line. */
interface BoardSources {
  /** When the lists' snapshot (Wikipedia) was last checked. */
  snapshotAt?: string;
  snapshotFailed: boolean;
}

/** One player's basis: what every item of his is measured from, and when ESPN was read for it. */
interface PlayerBasis {
  baseline: Baseline;
  fetchedAt: string;
}

export interface GameMilestones {
  gameId: string;
  /** Set when the game doesn't count in the regular season's numbers: nothing is listed then. */
  notCounted?: NotCounted;
  /** Both teams' players with what is within reach for them, away team first, in roster order. */
  players: (MilestonePlayer & { items: Item[]; basis?: PlayerBasis })[];
  /** Players whose numbers couldn't be read from ESPN. */
  unread: number;
  boards: BoardSources;
  /** The oldest of the players' reads: how fresh the list as a whole is. */
  fetchedAt?: string;
}

/** The all-time lists the milestones rank against, by the records' own keys. */
const BOARD_STATS: Partial<Record<CareerKey, Stat>> = {
  points: "pts",
  rebounds: "reb",
  assists: "ast",
  threePointers: "tpm",
  steals: "stl",
  blocks: "blk",
};

/**
 * At most this many earlier seasons' game logs are read from ESPN at once: a veteran has twenty, and a game's two
 * rosters about 200 the first time (each finished season is then in the shared cache for weeks).
 */
const PAST_LOG_READS = 6;
let reading = 0;
const waiting: (() => void)[] = [];
async function limited<T>(read: () => Promise<T>): Promise<T> {
  if (reading >= PAST_LOG_READS) await new Promise<void>((resolve) => waiting.push(resolve));
  reading++;
  try {
    return await read();
  } finally {
    reading--;
    waiting.shift()?.();
  }
}

/**
 * A player's baseline for a game (model.ts `buildBaseline`): ESPN's career and season totals, this season's game
 * log and every earlier season's, with the time ESPN's totals and this season's log were read. Kept in the
 * shared cache for the hour ESPN's numbers are kept, so the live checks every 25 seconds only read it.
 * Undefined when ESPN's numbers can't be read.
 */
async function playerBaseline(
  playerId: string,
  gameId: string,
  gameDate: string,
  seasonYear: number,
): Promise<Fetched<Baseline> | undefined> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(`espn:player:${playerId}`, `milestones:${gameId}`);
  const [stats, log] = await Promise.all([getCareerSeasonsFetched(playerId), getSeasonGameLogFetched(playerId)]);
  if (!stats.data) return undefined;
  const earlier = stats.data.seasons
    .map((s) => s.seasonYear)
    .filter((year) => year < seasonYear)
    .sort((a, b) => b - a);
  const past = new Map<number, PlayerGame[] | undefined>(
    await Promise.all(
      earlier.map(
        async (year) =>
          [
            year,
            await limited(() => getPastSeasonGameLog(playerId, year)).catch((error: unknown) => {
              console.error(`Milestones: ${playerId}'s ${year} game log failed`, error);
              return undefined;
            }),
          ] as const,
      ),
    ),
  );
  const baseline = buildBaseline({
    playerId,
    gameId,
    gameDate,
    seasonYear,
    career: stats.data.career,
    seasons: stats.data.seasons,
    current: log.data,
    past,
  });
  return { data: baseline, fetchedAt: oldest(stats.fetchedAt, log.fetchedAt)! };
}

/** Whether a game counts in the regular season's numbers, from the league's dates and the game's note. */
async function notCounted(game: Pick<Game, "date" | "note">): Promise<NotCounted | undefined> {
  if (game.note && /cup/i.test(game.note) && /championship|\bfinal\b/i.test(game.note)) return "cupFinal";
  // The league's dates are Pacific days (src/lib/espn/mappers.ts).
  const day = dayIn(game.date, "America/Los_Angeles");
  const dates = await getSeasonDates(seasonEndYear(day)).catch(() => []);
  const start = (milestone: string) => dates.find((d) => d.milestone === milestone)?.day;
  const regular = start("regularSeasonStart");
  const playIn = start("playInStart");
  const playoffs = start("playoffsStart");
  if (regular && day < regular) return "preseason";
  if (playoffs && day >= playoffs) return "playoffs";
  if (playIn && day >= playIn) return "playIn";
  return undefined;
}

/** The all-time lists for the six stats, with active players' totals kept current from ESPN (the Records page's). */
async function rankBoards(today: string): Promise<{ boards: RankBoard[]; sources: BoardSources }> {
  const records = await getRecords(today);
  const boards = records.career.flatMap((board): RankBoard[] => {
    const stat = BOARD_STATS[board.key];
    return stat
      ? [
          {
            stat,
            source: board.source,
            asOf: board.asOf,
            since: board.since,
            leaders: board.leaders.map((l) => ({
              espnId: l.espnId,
              name: l.name,
              zh: l.espnId ? playerZhName(l.espnId) : undefined,
              total: l.total,
              active: l.active,
            })),
          },
        ]
      : [];
  });
  return {
    boards,
    sources: { snapshotAt: records.sources.snapshotAt, snapshotFailed: records.sources.snapshotFailed },
  };
}

/**
 * The lists for the live checks: read again at most every 15 minutes on a server instance, since a check comes
 * every 25 seconds and the lists only move when a game ends.
 */
let boardsRead: { at: number; today: string; read: ReturnType<typeof rankBoards> } | undefined;
function liveBoards(today: string) {
  if (!boardsRead || boardsRead.today !== today || Date.now() - boardsRead.at > 15 * 60_000) {
    const read = rankBoards(today);
    boardsRead = { at: Date.now(), today, read };
    read.catch(() => {
      if (boardsRead?.read === read) boardsRead = undefined;
    });
  }
  return boardsRead.read;
}

const asPlayer = (p: PlayerSummary, teamId: string): MilestonePlayer => ({
  id: p.id,
  name: p.name,
  zh: playerZhName(p.id),
  teamId,
  headshot: p.headshot,
  ...(p.injuryStatus && { injury: p.injuryStatus }),
});

/** Listed out for the game: nothing is within reach. "Day-To-Day" and the like still play, with a note. */
const isOut = (injury?: string) => Boolean(injury && /^out/i.test(injury));

/**
 * What is within reach in a game for both teams' players (model.ts `pregameItems`), each with the numbers it is
 * measured from. `today` is the reader's day, `YYYY-MM-DD`, for the all-time lists.
 */
export async function gameMilestones(game: Game, today: string): Promise<GameMilestones> {
  const excluded = await notCounted(game);
  const [away, home, lists] = await Promise.all([
    getRosterFetched(game.away.team.id).catch(() => undefined),
    getRosterFetched(game.home.team.id).catch(() => undefined),
    excluded
      ? undefined
      : rankBoards(today).catch((error: unknown) => {
          console.error("Milestones: the all-time lists failed", error);
          return undefined;
        }),
  ]);
  const players = [
    ...(away?.data ?? []).map((p) => asPlayer(p, game.away.team.id)),
    ...(home?.data ?? []).map((p) => asPlayer(p, game.home.team.id)),
  ];
  const boards = { snapshotAt: lists?.sources.snapshotAt, snapshotFailed: lists?.sources.snapshotFailed ?? false };
  if (excluded) return { gameId: game.id, notCounted: excluded, players: [], unread: 0, boards };
  const season = seasonEndYear(dayIn(game.date, "America/Los_Angeles"));
  const read = await Promise.all(
    players.map(async (p) => {
      const basis = await playerBaseline(p.id, game.id, game.date, season).catch((error: unknown) => {
        console.error(`Milestones: ${p.id}'s numbers failed`, error);
        return undefined;
      });
      return {
        ...p,
        items: basis ? pregameItems(basis.data, lists?.boards ?? [], isOut(p.injury)) : [],
        basis: basis && { baseline: basis.data, fetchedAt: basis.fetchedAt },
      };
    }),
  );
  return {
    gameId: game.id,
    players: read,
    unread: read.filter((p) => !p.basis).length + (away ? 0 : 1) + (home ? 0 : 1),
    boards,
    fetchedAt: oldest(...read.map((p) => p.basis?.fetchedAt), away?.fetchedAt, home?.fetchedAt),
  };
}

/** The live checks' milestones: each player who has played with his alerts, and the numbers they come from. */
export interface LiveMilestones {
  notCounted?: NotCounted;
  players: (MilestonePlayer & { alerts: Alert[]; basis: PlayerBasis })[];
  /** Players in the box score whose numbers couldn't be read. */
  unread: number;
  boards: BoardSources;
  fetchedAt?: string;
}

/**
 * What the game so far means for everyone who has played (model.ts `liveAlerts`), for the post-game page's
 * checks of the live game. The baselines are the pre-game ones (cached), so a check only adds up the box score.
 */
export async function liveMilestones(
  game: Pick<Game, "id" | "date" | "note">,
  live: LiveGame,
  today: string,
): Promise<LiveMilestones> {
  const excluded = await notCounted(game);
  const lists = excluded ? undefined : await liveBoards(today).catch(() => undefined);
  const boards = { snapshotAt: lists?.sources.snapshotAt, snapshotFailed: lists?.sources.snapshotFailed ?? false };
  if (excluded) return { notCounted: excluded, players: [], unread: 0, boards };
  const season = seasonEndYear(dayIn(game.date, "America/Los_Angeles"));
  const lines = [live.away, live.home].flatMap((side) => side.players.map((p) => ({ side, p })));
  const read = await Promise.all(
    lines.map(async ({ side, p }) => {
      const basis = await playerBaseline(p.id, game.id, game.date, season).catch(() => undefined);
      if (!basis) return { unread: true as const };
      const alerts = liveAlerts(basis.data, p, live.state, lists?.boards ?? []);
      return {
        id: p.id,
        name: p.name,
        zh: playerZhName(p.id),
        teamId: side.teamId,
        headshot: p.headshot,
        alerts,
        basis: { baseline: basis.data, fetchedAt: basis.fetchedAt },
      };
    }),
  );
  const players = read.flatMap((r) => ("unread" in r ? [] : [r]));
  return {
    players: players.filter((p) => p.alerts.length > 0),
    unread: read.length - players.length,
    boards,
    fetchedAt: oldest(...players.map((p) => p.basis.fetchedAt)),
  };
}
