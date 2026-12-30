"use server";

import { requireUserClient } from "@/lib/auth";
import { getLiveGameFetched } from "@/lib/espn/client";
import { noteSchema, phaseSchema, shortlistSchema, styleSchema, type InterviewStyle } from "./inputs";
import {
  addNote,
  addToShortlist,
  ensureSession,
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

/** Moves the interview along: submitted to PR, PR's pick, the fallback, done (or back to picking). */
export async function phaseAction(
  input: { gameId: string; phase: "confirmed"; teamId: string; playerId: string } | { gameId: string; phase: string },
): Promise<Result<SessionView>> {
  const parsed = phaseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  return guarded(async () => {
    const { supabase } = await requireUserClient();
    const session = await ensureSession(supabase, parsed.data.gameId);
    const value = parsed.data;
    const confirmed = value.phase === "confirmed" ? { playerId: value.playerId, teamId: value.teamId } : null;
    // Going back to picking or to waiting on PR forgets PR's pick; the fallback and done keep it.
    const keep = value.phase === "fallback" || value.phase === "done";
    await updateSession(supabase, session.id, { phase: value.phase, ...(keep ? {} : { confirmed }) });
    return {
      ok: true,
      value: {
        ...session,
        phase: value.phase,
        ...(keep ? {} : { confirmed: confirmed ? { ...confirmed, at: new Date().toISOString() } : undefined }),
      },
    };
  });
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
