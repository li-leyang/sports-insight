import "server-only";

import { connection } from "next/server";
import { cache } from "react";
import { getMyGames } from "@/features/calendar/my-games";
import { getAllowedUser } from "@/lib/auth";
import { getGame, getLiveGameFetched } from "@/lib/espn/client";
import type { Game } from "@/lib/nba/types";
import { createClient } from "@/lib/supabase/server";
import { AUTO_DONE_AFTER_MS, interviewStatus, type InterviewStatus } from "./status";
import { NotReady, readSessions } from "./store";
import type { SessionView } from "./types";

/** A game on the Post-game tab: where its interview stands, with the game as it is now when it is on. */
export interface PostgameTabItem {
  game: Game;
  status: InterviewStatus;
  session?: SessionView;
  /** The score and clock right now, for a game that is on. */
  now?: {
    state: "pre" | "in" | "post";
    period?: number;
    clock?: string;
    statusDetail: string;
    home: number;
    away: number;
  };
}

export interface PostgameTab {
  /** From tip-off until done: open to work in. */
  live: PostgameTabItem[];
  /** Her next covered games, not started yet: shown, not opened. */
  upcoming: PostgameTabItem[];
  /** Interviews done (by her, or by themselves 2 hours after the final), newest first: the archive. */
  done: PostgameTabItem[];
  /** Whether she covers any game at all. */
  coversAny: boolean;
}

/** How many of her next games the tab lists before they start. */
const UPCOMING = 5;
/** A game she opened from its page but doesn't cover shows on the tab this long after she opened it. */
const OPENED_MS = 3 * 86_400_000;
/** Without ESPN's end time, a final game reads as ended this long after tip-off (status.ts). */
const LONG_GAME_MS = 4 * 3_600_000;

/**
 * The Post-game tab's games: the games she covers (the same list the Prep tab reads) and those whose interview
 * she opened from a game's page, each with where its interview stands. A game that may be on (past its tip-off,
 * not long final) is read live from ESPN, for its real state and its end time. `undefined` when the feature can't
 * be used (signed out, Supabase not configured); `"not_ready"` before migrations 0019 and 0021.
 */
export const getPostgameTab = cache(async (): Promise<PostgameTab | "not_ready" | undefined> => {
  await connection();
  const [user, supabase] = await Promise.all([getAllowedUser(), createClient()]);
  if (!user || !supabase) return undefined;
  const now = Date.now();
  let sessions;
  try {
    sessions = await readSessions(supabase);
  } catch (error) {
    if (error instanceof NotReady) return "not_ready";
    throw error;
  }
  const mine = await getMyGames();
  const covered = new Set(mine.map((g) => g.id));
  const others = [...sessions.values()].filter((s) => !covered.has(s.gameId));
  const read = await Promise.all(others.map((s) => getGame(s.gameId).catch(() => null)));
  const games = [...mine, ...read.filter((g): g is Game => g !== null)];

  const items = await Promise.all(
    games.map(async (game): Promise<PostgameTabItem> => {
      const session = sessions.get(game.id);
      const tip = Date.parse(game.date);
      // Maybe on, or just over without a known end: ESPN's live game has the real state and when it ended. (The
      // schedule is read less often; an interview she has open is read until its end is known.)
      const maybeOn =
        tip <= now &&
        !session?.doneAt &&
        (game.state !== "post" ||
          (session !== undefined && !session.endedAt) ||
          now < tip + LONG_GAME_MS + AUTO_DONE_AFTER_MS);
      const live = maybeOn ? (await getLiveGameFetched(game.id).catch(() => undefined))?.data : undefined;
      const state = live?.state ?? game.state;
      const status = interviewStatus(
        { state, date: game.date, endedAt: live?.endedAt ?? session?.endedAt },
        session,
        now,
      );
      return {
        game,
        status,
        ...(session && { session }),
        ...(live &&
          state !== "pre" && {
            now: {
              state,
              period: live.period,
              clock: live.clock,
              statusDetail: live.statusDetail,
              home: live.home.score,
              away: live.away.score,
            },
          }),
      };
    }),
  );

  const byDate = (a: PostgameTabItem, b: PostgameTabItem) => a.game.date.localeCompare(b.game.date);
  const opened = (i: PostgameTabItem) =>
    covered.has(i.game.id) || (i.session && now - Date.parse(sessions.get(i.game.id)!.createdAt) < OPENED_MS);
  return {
    live: items.filter((i) => i.status === "live" && opened(i)).sort(byDate),
    upcoming: items
      .filter((i) => i.status === "upcoming" && covered.has(i.game.id))
      .sort(byDate)
      .slice(0, UPCOMING),
    // The archive holds the interviews she opened.
    done: items.filter((i) => i.status === "done" && i.session).sort((a, b) => byDate(b, a)),
    coversAny: mine.some((g) => g.state !== "post"),
  };
});
