import "server-only";

import { getLiveGameFetched } from "@/lib/espn/client";
import type { Fetched } from "@/lib/freshness";
import type { LiveGame } from "@/lib/nba/types";
import { isDualMode, latestCheckpoint, teamsToPrepare, type GameClock, type SetCheckpoint } from "./checkpoints";
import { runQuestions } from "./generate";
import { postgameModels } from "./provider";
import {
  findSession,
  readNotes,
  readRuns,
  readSets,
  readShortlist,
  readStyleOf,
  startRun,
  updateSession,
  type Client,
} from "./store";
import type { LiveView, PollResult, SessionView } from "./types";

function clockOf(game: LiveGame): GameClock {
  return {
    state: game.state,
    period: game.period,
    clock: game.clock,
    betweenPeriods: game.betweenPeriods,
    homeScore: game.home.score,
    awayScore: game.away.score,
  };
}

export function liveView({ data: game, fetchedAt }: Fetched<LiveGame>): LiveView {
  const side = (s: LiveGame["home"]) => ({
    id: s.teamId,
    abbreviation: s.abbreviation,
    score: s.score,
    ...(s.winner !== undefined && { winner: s.winner }),
  });
  return {
    state: game.state,
    period: game.period,
    clock: game.clock,
    betweenPeriods: game.betweenPeriods,
    statusDetail: game.statusDetail,
    home: side(game.home),
    away: side(game.away),
    lines: Object.fromEntries(
      [game.home, game.away].flatMap((s) =>
        s.players.map((p) => [p.id, { pts: p.pts, reb: p.reb, ast: p.ast, min: p.min }] as const),
      ),
    ),
    fetchedAt,
  };
}

const winnerOf = (game: LiveGame) =>
  game.home.winner ? game.home.teamId : game.away.winner ? game.away.teamId : undefined;

export interface ScheduleOptions {
  supabase: Client;
  session: SessionView;
  game: LiveGame;
  teamId: string;
  checkpoint: SetCheckpoint;
  trigger: "checkpoint" | "manual" | "confirm";
  /** Only this player (PR's pick). */
  playerId?: string;
  /** Keeps the request alive until the run is saved (Next.js `after`). */
  keepAlive: (work: Promise<unknown>) => void;
}

/**
 * Starts a question run for one team and writes it in the background. For a checkpoint already claimed, nothing
 * happens. Returns the run's id, or when she can try again when she has no runs left.
 */
export async function scheduleQuestions(
  options: ScheduleOptions,
): Promise<{ runId?: string; existing?: boolean; retryAt?: string; notConfigured?: boolean }> {
  const { supabase, session, game, teamId, checkpoint, trigger, playerId, keepAlive } = options;
  const models = postgameModels("questions", process.env);
  if (!models.length) return { notConfigured: true };
  const started = await startRun(supabase, {
    sessionId: session.id,
    kind: "questions",
    trigger,
    checkpoint,
    teamId,
    model: models[0],
  });
  if (!("id" in started)) return { retryAt: started.retryAt };
  if (started.existing) return { runId: started.id, existing: true };
  keepAlive(
    (async () => {
      const [shortlist, notes, style] = await Promise.all([
        readShortlist(supabase, session.id),
        readNotes(supabase, session.id),
        readStyleOf(supabase),
      ]);
      const listed = shortlist.filter((e) => e.teamId === teamId).map((e) => e.playerId);
      const confirmed = session.confirmed?.teamId === teamId ? session.confirmed.playerId : undefined;
      const playerIds = playerId ? [playerId] : [...new Set([...(confirmed ? [confirmed] : []), ...listed])];
      await runQuestions({
        supabase,
        run: { id: started.id, sessionId: session.id, teamId, checkpoint, trigger },
        game,
        playerIds,
        confirmed: playerId,
        notes,
        style,
        models,
      });
    })().catch((error: unknown) => console.error("Post-game run failed", error)),
  );
  return { runId: started.id };
}

/**
 * One check of the game while her post-game page is open: reads ESPN's live game, keeps the session's mode (dual
 * while it is close late) and, when the game has reached a checkpoint with no sets yet, starts writing them for
 * the teams to prepare, in the background. Returns the game, the sets written since `since` and her runs.
 */
export async function checkGame(
  supabase: Client,
  gameId: string,
  since: string | undefined,
  keepAlive: ScheduleOptions["keepAlive"],
): Promise<PollResult> {
  const [session, read] = await Promise.all([findSession(supabase, gameId), getLiveGameFetched(gameId)]);
  if (!session) return { live: read.data && liveView(read as Fetched<LiveGame>), mode: "single", sets: [], runs: [] };
  const game = read.data;
  let mode = session.mode;
  let rateLimitedUntil: string | undefined;
  if (game) {
    const clock = clockOf(game);
    mode = isDualMode(clock) ? "dual" : "single";
    if (mode !== session.mode) await updateSession(supabase, session.id, { mode });
    const checkpoint = latestCheckpoint(clock);
    if (checkpoint && session.phase !== "done") {
      const teams = teamsToPrepare(clock, { home: game.home.teamId, away: game.away.teamId }, winnerOf(game));
      for (const teamId of teams) {
        const started = await scheduleQuestions({
          supabase,
          session,
          game,
          teamId,
          checkpoint,
          trigger: "checkpoint",
          keepAlive,
        });
        if (started.retryAt) rateLimitedUntil = started.retryAt;
      }
    }
  }
  const [sets, runs] = await Promise.all([readSets(supabase, session.id, since), readRuns(supabase, session.id)]);
  return {
    live: game && liveView(read as Fetched<LiveGame>),
    mode,
    sets,
    runs,
    ...(rateLimitedUntil && { rateLimitedUntil }),
  };
}
