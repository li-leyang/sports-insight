import "server-only";

import { dayIn } from "@/features/calendar/model";
import { liveMilestones, type LiveMilestones } from "@/features/milestones/api";
import { getGame, getLiveGameFetched } from "@/lib/espn/client";
import type { Fetched } from "@/lib/freshness";
import type { LiveGame } from "@/lib/nba/types";
import { isClose, latestCheckpoint, type GameClock, type SetCheckpoint } from "./checkpoints";
import { runQuestions } from "./generate";
import { postgameModels } from "./provider";
import { checkpointPlan, checkpointTeams, interviewStatus, isEmptyPlan, teamsToPrepare, type RunPlan } from "./status";
import {
  findSession,
  readNotes,
  readRuns,
  readSets,
  readShortlist,
  readStyleOf,
  readUsage,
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
        s.players.map((p) => [p.id, { pts: p.pts, reb: p.reb, ast: p.ast, min: p.min, starter: p.starter }] as const),
      ),
    ),
    ...(game.endedAt && { endedAt: game.endedAt }),
    fetchedAt,
  };
}

const winnerOf = (game: LiveGame) =>
  game.home.winner ? game.home.teamId : game.away.winner ? game.away.teamId : undefined;

export interface ScheduleOptions {
  supabase: Client;
  session: SessionView;
  game: LiveGame;
  /** What to write (generatePlan, checkpointPlan): not empty. */
  plan: RunPlan;
  checkpoint: SetCheckpoint;
  trigger: "checkpoint" | "manual";
  /** Keeps the request alive until the run is saved (Next.js `after`). */
  keepAlive: (work: Promise<unknown>) => void;
}

/**
 * Starts a question run (both teams' sets in one model call) and writes it in the background. For a key moment
 * already claimed, nothing happens. Returns the run's id, or when she can try again when she has no runs left.
 */
export async function scheduleQuestions(
  options: ScheduleOptions,
): Promise<{ runId?: string; existing?: boolean; retryAt?: string; notConfigured?: boolean }> {
  const { supabase, session, game, plan, checkpoint, trigger, keepAlive } = options;
  const models = postgameModels("questions", process.env);
  if (!models.length) return { notConfigured: true };
  const started = await startRun(supabase, {
    sessionId: session.id,
    kind: "questions",
    trigger,
    checkpoint,
    model: models[0],
  });
  if (!("id" in started)) return { retryAt: started.retryAt };
  if (started.existing) return { runId: started.id, existing: true };
  keepAlive(
    (async () => {
      const [notes, style] = await Promise.all([readNotes(supabase, session.id), readStyleOf(supabase)]);
      await runQuestions({
        supabase,
        run: { id: started.id, sessionId: session.id, checkpoint, trigger },
        game,
        playerIds: plan.playerIds,
        teamIds: plan.teamIds,
        confirmed: session.picks.map((p) => p.playerId).filter((id) => plan.playerIds.includes(id)),
        notes,
        style,
        models,
      });
    })().catch((error: unknown) => console.error("Post-game run failed", error)),
  );
  return { runId: started.id };
}

/**
 * How long a check waits for the milestones: a moment, so the check of the game is never held up. The players'
 * numbers are cached once read; the first time, for a game's two rosters, takes longer, and that work goes on
 * after the answer, for the next check.
 */
const MILESTONES_WAIT_MS = 1_500;

/** The milestones of the game so far, or undefined when they aren't ready within the wait. */
async function milestonesNow(
  gameId: string,
  game: LiveGame,
  keepAlive: ScheduleOptions["keepAlive"],
): Promise<LiveMilestones | undefined> {
  const work = getGame(gameId)
    .then((scheduled) =>
      scheduled ? liveMilestones(scheduled, game, dayIn(new Date().toISOString(), "America/New_York")) : undefined,
    )
    .catch((error: unknown) => {
      console.error(`Milestones for ${gameId} failed`, error);
      return undefined;
    });
  keepAlive(work);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), MILESTONES_WAIT_MS);
  });
  const result = await Promise.race([work, timeout]);
  clearTimeout(timer);
  return result;
}

/** The teams to prepare now, the interviewed one first (status.ts). */
export function preparedTeams(game: LiveGame, session: SessionView): string[] {
  return teamsToPrepare(
    clockOf(game),
    { home: game.home.teamId, away: game.away.teamId },
    session.interviewTeamId,
    winnerOf(game),
  );
}

/**
 * One check of the game while her post-game page is open: reads ESPN's live game, keeps the session's mode (dual
 * while it is close late), its end time and whether it is done (2 hours after the final), and at a key moment
 * refreshes the questions she has (both teams in one run), in the background. Returns the game, the sets written since `since`, her
 * runs and what she has left.
 */
export async function checkGame(
  supabase: Client,
  gameId: string,
  since: string | undefined,
  keepAlive: ScheduleOptions["keepAlive"],
): Promise<PollResult> {
  const [found, read] = await Promise.all([findSession(supabase, gameId), getLiveGameFetched(gameId)]);
  if (!found) return { live: read.data && liveView(read as Fetched<LiveGame>), mode: "single", sets: [], runs: [] };
  let session = found;
  const game = read.data;
  const milestones = game ? milestonesNow(gameId, game, keepAlive) : undefined;
  let mode = session.mode;
  let rateLimitedUntil: string | undefined;
  if (game) {
    const clock = clockOf(game);
    mode = isClose(clock) ? "dual" : "single";
    const ended = game.endedAt && game.endedAt !== session.endedAt ? game.endedAt : undefined;
    const done = !session.doneAt && interviewStatus(game, session, Date.now()) === "done";
    if (mode !== session.mode || ended || done) {
      await updateSession(supabase, session.id, {
        mode,
        ...(ended && { endedAt: ended }),
        ...(done && { done: { by: "auto" } }),
      });
      session = (await findSession(supabase, gameId)) ?? session;
    }
    const checkpoint = latestCheckpoint(clock);
    if (checkpoint && !session.doneAt) {
      const [ticked, all] = await Promise.all([readShortlist(supabase, session.id), readSets(supabase, session.id)]);
      const plan = checkpointPlan({
        sets: all,
        ticked,
        teams: checkpointTeams(clock, { home: game.home.teamId, away: game.away.teamId }, winnerOf(game)),
        game,
        confirmed: session.picks.map((p) => p.playerId),
      });
      if (!isEmptyPlan(plan)) {
        const started = await scheduleQuestions({
          supabase,
          session,
          game,
          plan,
          checkpoint,
          trigger: "checkpoint",
          keepAlive,
        });
        if (started.retryAt) rateLimitedUntil = started.retryAt;
      }
    }
  }
  const [sets, runs, usage] = await Promise.all([
    readSets(supabase, session.id, since),
    readRuns(supabase, session.id),
    readUsage(supabase),
  ]);
  const reached = await milestones;
  return {
    live: game && liveView(read as Fetched<LiveGame>),
    mode,
    session,
    usage,
    sets,
    runs,
    ...(rateLimitedUntil && { rateLimitedUntil }),
    ...(reached && { milestones: reached }),
  };
}
