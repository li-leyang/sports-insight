"use server";

import { requireUserClient } from "@/lib/auth";
import { getLiveGameFetched } from "@/lib/espn/client";
import {
  doneSchema,
  interviewTeamSchema,
  noteSchema,
  prPickSchema,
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
  readShortlist,
  removeFromShortlist,
  saveStyleOf,
  updateSession,
} from "./store";
import type { NoteView, SessionView, ShortlistEntry } from "./types";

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
 * The player PR assigned, changed as often as PR changes its mind, or none. His team becomes the one she
 * interviews. Writes no questions by itself.
 */
export async function prPickAction(input: {
  gameId: string;
  pick: { teamId: string; playerId: string } | null;
}): Promise<Result<SessionView>> {
  const parsed = prPickSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { gameId, pick } = parsed.data;
  return guarded(() => changed(gameId, { confirmed: pick, ...(pick && { interviewTeamId: pick.teamId }) }));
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
