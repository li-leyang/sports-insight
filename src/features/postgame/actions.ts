"use server";

import { requireUserClient } from "@/lib/auth";
import { getLiveGameFetched } from "@/lib/espn/client";
import {
  doneSchema,
  interviewTeamSchema,
  noteSchema,
  pickSchema,
  prPickSchema,
  prSentSchema,
  shortlistSchema,
  styleSchema,
  type InterviewStyle,
} from "./inputs";
import {
  addNote,
  addToShortlist,
  ensureSession,
  findSession,
  NotReady,
  readPicked,
  readShortlist,
  removeFromShortlist,
  saveStyleOf,
  setPicked,
  updateSession,
} from "./store";
import { isClose } from "./checkpoints";
import { withoutPick, withPick } from "./picks";
import type { NoteView, PickedQuestionView, SessionView, ShortlistEntry } from "./types";

type Result<T> = { ok: true; value: T } | { ok: false; error: "invalid" | "full" | "not_ready" | "failed" };

async function guarded<T>(work: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof NotReady) return { ok: false, error: "not_ready" };
    console.error("Post-game action failed", error);
    return { ok: false, error: "failed" };
  }
}

/**
 * Saves a sideline note, stamped with the game's period, clock and score as ESPN has them now (read here, not
 * taken from the page, so the stamp is the game's).
 */
export async function addNoteAction(input: { gameId: string; body: string }): Promise<Result<NoteView>> {
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  return guarded(async () => {
    const { supabase } = await requireUserClient();
    const [session, live] = await Promise.all([
      ensureSession(supabase, parsed.data.gameId),
      getLiveGameFetched(parsed.data.gameId).catch(() => undefined),
    ]);
    const game = live?.data;
    const note = await addNote(supabase, session.id, {
      body: parsed.data.body,
      state: game?.state ?? "pre",
      ...(game &&
        game.state !== "pre" && {
          period: game.period,
          clock: game.clock,
          homeScore: game.home.score,
          awayScore: game.away.score,
        }),
    });
    return { ok: true, value: note };
  });
}

/** Adds a player to (or takes one off) a team's shortlist; "full" when the team has three already. */
export async function shortlistAction(input: {
  gameId: string;
  teamId: string;
  playerId: string;
  on: boolean;
}): Promise<Result<ShortlistEntry[]>> {
  const parsed = shortlistSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  return guarded(async () => {
    const { supabase } = await requireUserClient();
    const { gameId, teamId, playerId, on } = parsed.data;
    const session = await ensureSession(supabase, gameId);
    if (on) {
      if (!(await addToShortlist(supabase, session.id, teamId, playerId))) return { ok: false, error: "full" };
    } else await removeFromShortlist(supabase, session.id, playerId);
    return { ok: true, value: await readShortlist(supabase, session.id) };
  });
}

/** The session as it is now, after a change. */
async function changed(gameId: string, patch: Parameters<typeof updateSession>[2]): Promise<Result<SessionView>> {
  const { supabase } = await requireUserClient();
  const session = await ensureSession(supabase, gameId);
  await updateSession(supabase, session.id, patch);
  return { ok: true, value: (await findSession(supabase, gameId)) ?? session };
}

/** The team she interviews (until the final, when it is the winner); null to follow the game again. */
export async function interviewTeamAction(input: {
  gameId: string;
  teamId: string | null;
}): Promise<Result<SessionView>> {
  const parsed = interviewTeamSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  return guarded(() => changed(parsed.data.gameId, { interviewTeamId: parsed.data.teamId }));
}

/**
 * PR's pick, changed as often as PR changes its mind: set (his team becomes the one she interviews), dropped, or
 * all cleared. In a close game, as ESPN has it now, PR can pick one on each team (picks.ts). The page writes his
 * questions next.
 */
export async function prPickAction(input: {
  gameId: string;
  set?: { teamId: string; playerId: string };
  drop?: string;
}): Promise<Result<SessionView>> {
  const parsed = prPickSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { gameId, set, drop } = parsed.data;
  return guarded(async () => {
    const { supabase } = await requireUserClient();
    const [session, live] = await Promise.all([
      ensureSession(supabase, gameId),
      set ? getLiveGameFetched(gameId).catch(() => undefined) : undefined,
    ]);
    const game = live?.data;
    const two = game ? isClose({ ...game, homeScore: game.home.score, awayScore: game.away.score }) : false;
    const picks = set
      ? withPick(session.picks, { ...set, at: new Date().toISOString() }, two)
      : drop
        ? withoutPick(session.picks, drop)
        : [];
    // She interviews PR's new pick's team; dropping the pick of the team she interviews moves her to the other.
    const interviewTeamId = set
      ? set.teamId
      : picks.length && !picks.some((p) => p.teamId === session.interviewTeamId)
        ? picks[0].teamId
        : undefined;
    await updateSession(supabase, session.id, { picks, ...(interviewTeamId && { interviewTeamId }) });
    return { ok: true, value: (await findSession(supabase, gameId)) ?? session };
  });
}

/**
 * She sent her players to PR (the page copied the list for her to send): the ones ticked now are saved as sent,
 * and the page waits for PR's answer. Or she takes it back, to send again.
 */
export async function prSentAction(input: { gameId: string; sent: boolean }): Promise<Result<SessionView>> {
  const parsed = prSentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  return guarded(async () => {
    const { supabase } = await requireUserClient();
    const session = await ensureSession(supabase, parsed.data.gameId);
    const players = parsed.data.sent ? (await readShortlist(supabase, session.id)).map((e) => e.playerId) : [];
    if (parsed.data.sent && !players.length) return { ok: false, error: "invalid" };
    await updateSession(supabase, session.id, { prSent: parsed.data.sent ? players : null });
    return { ok: true, value: (await findSession(supabase, parsed.data.gameId)) ?? session };
  });
}

/** Picks a question to ask (or takes it back); returns all her picks, in the order she picked them. */
export async function pickAction(input: {
  gameId: string;
  setId: string;
  index: number;
  on: boolean;
}): Promise<Result<PickedQuestionView[]>> {
  const parsed = pickSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  return guarded(async () => {
    const { supabase } = await requireUserClient();
    const { gameId, setId, index, on } = parsed.data;
    const session = await ensureSession(supabase, gameId);
    if (!(await setPicked(supabase, session.id, { setId, index, on }))) return { ok: false, error: "invalid" };
    return { ok: true, value: await readPicked(supabase, session.id) };
  });
}

/** She finished the interview (it moves to the archive), or opened it again. */
export async function doneAction(input: { gameId: string; done: boolean }): Promise<Result<SessionView>> {
  const parsed = doneSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  return guarded(() => changed(parsed.data.gameId, { done: parsed.data.done ? { by: "user" } : null }));
}

/** Saves her interview style (Profile). */
export async function saveStyleAction(input: InterviewStyle): Promise<Result<InterviewStyle>> {
  const parsed = styleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  return guarded(async () => {
    const { supabase } = await requireUserClient();
    await saveStyleOf(supabase, parsed.data);
    return { ok: true, value: parsed.data };
  });
}
