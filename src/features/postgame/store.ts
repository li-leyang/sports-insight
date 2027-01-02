import "server-only";

import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { siteZhNames } from "@/i18n/site-zh-names";
import type { Database, Tables } from "@/lib/supabase/database.types";
import { isMissingSchema } from "@/lib/supabase/optional";
import { isSetCheckpoint, type SetCheckpoint } from "./checkpoints";
import type { Snapshot, StampedNote } from "./grounding";
import type { PrPick } from "./picks";
import { freeSlot, readStyle, type InterviewStyle } from "./inputs";
import { POSTGAME_LIMITS, type PostgameQuota, type RunKind } from "./quota";
import { readQuestions, type DraftSet } from "./schema";
import type {
  Mode,
  NoteView,
  PickedQuestionView,
  QuestionSetView,
  RunView,
  SessionView,
  ShortlistEntry,
  TranslationView,
  Usage,
} from "./types";

export type Client = SupabaseClient<Database>;

/**
 * The tables come with migration 0019, and their round-2 shape with 0021. Until both are applied, PostgREST
 * answers "table not found" (PGRST205), "column not found" (PGRST204) or "function not found" (PGRST202), or
 * Postgres "undefined table" (42P01) / "undefined column" (42703) / "undefined function" (42883), and the page says
 * the feature needs a database update instead of failing.
 */
export class NotReady extends Error {}

function check(error: PostgrestError | null, what: string): void {
  if (!error) return;
  if (isMissingSchema(error.code)) throw new NotReady(what);
  throw new Error(`${what} failed: ${error.message}`);
}

/** A run still "running" this long after it started was cut off (its function's limit is a minute). */
const STALE_RUN_MS = 2 * 60_000;

const sessionView = (row: Tables<"postgame_sessions">): SessionView => ({
  id: row.id,
  mode: row.mode,
  ...(row.interview_team_id && { interviewTeamId: row.interview_team_id }),
  ...(row.pr_sent_at && row.pr_sent_players && { prSent: { at: row.pr_sent_at, players: row.pr_sent_players } }),
  picks: [
    ...(row.confirmed_player_id && row.confirmed_team_id
      ? [{ playerId: row.confirmed_player_id, teamId: row.confirmed_team_id, at: row.confirmed_at ?? "" }]
      : []),
    ...(row.confirmed_other_player_id && row.confirmed_other_team_id
      ? [
          {
            playerId: row.confirmed_other_player_id,
            teamId: row.confirmed_other_team_id,
            at: row.confirmed_other_at ?? "",
          },
        ]
      : []),
  ],
  ...(row.ended_at && { endedAt: row.ended_at }),
  ...(row.done_at && row.done_by && { doneAt: row.done_at, doneBy: row.done_by }),
});

/** Her session for the game, made the first time she opens its page. */
export async function ensureSession(supabase: Client, gameId: string): Promise<SessionView> {
  const found = await supabase.from("postgame_sessions").select("*").eq("game_id", gameId).maybeSingle();
  check(found.error, "Reading the post-game session");
  if (found.data) return sessionView(found.data);
  const made = await supabase
    .from("postgame_sessions")
    .upsert({ game_id: gameId }, { onConflict: "user_id,game_id", ignoreDuplicates: true })
    .select("*")
    .maybeSingle();
  check(made.error, "Starting the post-game session");
  if (made.data) return sessionView(made.data);
  // Another request made it first.
  const again = await supabase.from("postgame_sessions").select("*").eq("game_id", gameId).single();
  check(again.error, "Reading the post-game session");
  return sessionView(again.data!);
}

/** Her session for the game, if she has opened its page. */
export async function findSession(supabase: Client, gameId: string): Promise<SessionView | undefined> {
  const { data, error } = await supabase.from("postgame_sessions").select("*").eq("game_id", gameId).maybeSingle();
  check(error, "Reading the post-game session");
  return data ? sessionView(data) : undefined;
}

export async function updateSession(
  supabase: Client,
  sessionId: string,
  patch: {
    mode?: Mode;
    interviewTeamId?: string | null;
    /** PR's picks, all of them (none: cleared); one a team, the first in the first slot. */
    picks?: PrPick[];
    /** The players she sent PR (none: not sent). */
    prSent?: string[] | null;
    endedAt?: string;
    done?: { by: "user" | "auto" } | null;
  },
): Promise<void> {
  const { error } = await supabase
    .from("postgame_sessions")
    .update({
      ...(patch.mode && { mode: patch.mode }),
      ...(patch.interviewTeamId !== undefined && { interview_team_id: patch.interviewTeamId }),
      ...(patch.endedAt && { ended_at: patch.endedAt }),
      ...(patch.prSent !== undefined && {
        pr_sent_at: patch.prSent ? new Date().toISOString() : null,
        pr_sent_players: patch.prSent,
      }),
      ...(patch.done !== undefined && {
        done_at: patch.done ? new Date().toISOString() : null,
        done_by: patch.done?.by ?? null,
      }),
      ...(patch.picks && {
        confirmed_player_id: patch.picks[0]?.playerId ?? null,
        confirmed_team_id: patch.picks[0]?.teamId ?? null,
        confirmed_at: patch.picks[0]?.at ?? null,
        confirmed_other_player_id: patch.picks[1]?.playerId ?? null,
        confirmed_other_team_id: patch.picks[1]?.teamId ?? null,
        confirmed_other_at: patch.picks[1]?.at ?? null,
      }),
      updated_at: new Date().toISOString(),
    })
    .eq("id", sessionId);
  check(error, "Updating the post-game session");
}

export async function readShortlist(supabase: Client, sessionId: string): Promise<ShortlistEntry[]> {
  const { data, error } = await supabase
    .from("postgame_shortlist")
    .select("team_id, player_id, slot")
    .eq("session_id", sessionId)
    .order("slot");
  check(error, "Reading the shortlist");
  return (data ?? []).map((r) => ({ teamId: r.team_id, playerId: r.player_id, slot: r.slot }));
}

/**
 * Adds a player to a team's shortlist, in its first free slot; false when the team already has three (the
 * database holds the limit: a slot is one player, so a fourth has nowhere to go).
 */
export async function addToShortlist(
  supabase: Client,
  sessionId: string,
  teamId: string,
  playerId: string,
): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const list = await readShortlist(supabase, sessionId);
    if (list.some((e) => e.playerId === playerId)) return true;
    const slot = freeSlot(list.filter((e) => e.teamId === teamId).map((e) => e.slot));
    if (!slot) return false;
    const { error } = await supabase
      .from("postgame_shortlist")
      .insert({ session_id: sessionId, team_id: teamId, player_id: playerId, slot });
    // Taken by a request at the same time: read again.
    if (error?.code === "23505") continue;
    check(error, "Adding to the shortlist");
    return true;
  }
  return false;
}

export async function removeFromShortlist(supabase: Client, sessionId: string, playerId: string): Promise<void> {
  const { error } = await supabase
    .from("postgame_shortlist")
    .delete()
    .eq("session_id", sessionId)
    .eq("player_id", playerId);
  check(error, "Removing from the shortlist");
}

const noteView = (r: Tables<"postgame_notes">): NoteView => ({
  id: r.id,
  body: r.body,
  period: r.period ?? undefined,
  clock: r.clock ?? undefined,
  homeScore: r.home_score ?? undefined,
  awayScore: r.away_score ?? undefined,
  state: r.game_state,
  createdAt: r.created_at,
});

export async function readNotes(supabase: Client, sessionId: string): Promise<NoteView[]> {
  const { data, error } = await supabase
    .from("postgame_notes")
    .select("*")
    .eq("session_id", sessionId)
    .order("created_at")
    .limit(200);
  check(error, "Reading the notes");
  return (data ?? []).map(noteView);
}

export async function addNote(supabase: Client, sessionId: string, note: StampedNote): Promise<NoteView> {
  const { data, error } = await supabase
    .from("postgame_notes")
    .insert({
      session_id: sessionId,
      body: note.body,
      period: note.period ?? null,
      clock: note.clock && /^\d{1,2}(:\d{2}|\.\d)?$/.test(note.clock) ? note.clock : null,
      home_score: note.homeScore ?? null,
      away_score: note.awayScore ?? null,
      game_state: note.state,
    })
    .select("*")
    .single();
  check(error, "Saving the note");
  return noteView(data!);
}

const checkpointOf = (value: string | null): SetCheckpoint => (value && isSetCheckpoint(value) ? value : "manual");

/** What a question is about, for the site's Chinese names in its intent. */
const aboutOf = (r: { team_id: string; player_id: string | null }) => ({
  players: r.player_id ? [r.player_id] : [],
  teams: [r.team_id],
});

const setView = (r: Tables<"postgame_question_sets">): QuestionSetView => ({
  id: r.id,
  runId: r.run_id,
  scenario: r.scenario,
  teamId: r.team_id,
  playerId: r.player_id ?? undefined,
  checkpoint: checkpointOf(r.checkpoint),
  snapshot: r.snapshot as unknown as Snapshot,
  // The intents with the site's Chinese names for any the model left in English (sets written before the glossary).
  questions: readQuestions(r.questions).map((q) => ({ ...q, intent: siteZhNames(q.intent, aboutOf(r)) })),
  model: r.model ?? undefined,
  createdAt: r.created_at,
});

/** Her question sets for the session, newest first; only those written after `since` when given. */
export async function readSets(supabase: Client, sessionId: string, since?: string): Promise<QuestionSetView[]> {
  let query = supabase
    .from("postgame_question_sets")
    .select("*")
    .eq("session_id", sessionId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (since) query = query.gt("created_at", since);
  const { data, error } = await query;
  check(error, "Reading the question sets");
  return (data ?? []).map(setView);
}

export async function saveSets(
  supabase: Client,
  run: { id: string; sessionId: string; checkpoint: SetCheckpoint },
  sets: DraftSet[],
  snapshot: Snapshot,
  model: string,
): Promise<void> {
  const { error } = await supabase.from("postgame_question_sets").insert(
    sets.map((s) => ({
      run_id: run.id,
      session_id: run.sessionId,
      scenario: s.scenario,
      team_id: s.teamId,
      player_id: s.scenario === "player" ? (s.playerId ?? null) : null,
      checkpoint: run.checkpoint,
      snapshot: snapshot as unknown as Tables<"postgame_question_sets">["snapshot"],
      questions: s.questions as unknown as Tables<"postgame_question_sets">["questions"],
      model,
    })),
  );
  check(error, "Saving the question sets");
}

const pickedView = (r: Tables<"postgame_picked_questions">): PickedQuestionView => ({
  id: r.id,
  setId: r.set_id,
  index: r.question_index,
  scenario: r.scenario,
  teamId: r.team_id,
  ...(r.player_id && { playerId: r.player_id }),
  question: r.question,
  intent: siteZhNames(r.intent, aboutOf(r)),
  checkpoint: checkpointOf(r.checkpoint),
  snapshot: r.snapshot as unknown as Snapshot,
  pickedAt: r.picked_at,
});

/** The questions she picked, in the order she picked them. */
export async function readPicked(supabase: Client, sessionId: string): Promise<PickedQuestionView[]> {
  const { data, error } = await supabase
    .from("postgame_picked_questions")
    .select("*")
    .eq("session_id", sessionId)
    .order("picked_at")
    .limit(200);
  check(error, "Reading the picked questions");
  return (data ?? []).map(pickedView);
}

/**
 * Picks a question of one of her sets (copied, with its moment and score, so the pick outlives the set), or
 * takes a pick back. Picking one again is a no-op. False when the set or the question isn't hers or is gone.
 */
export async function setPicked(
  supabase: Client,
  sessionId: string,
  pick: { setId: string; index: number; on: boolean },
): Promise<boolean> {
  if (!pick.on) {
    const { error } = await supabase
      .from("postgame_picked_questions")
      .delete()
      .eq("session_id", sessionId)
      .eq("set_id", pick.setId)
      .eq("question_index", pick.index);
    check(error, "Taking back a picked question");
    return true;
  }
  const found = await supabase
    .from("postgame_question_sets")
    .select("*")
    .eq("session_id", sessionId)
    .eq("id", pick.setId)
    .maybeSingle();
  check(found.error, "Reading the question set");
  const question = found.data && readQuestions(found.data.questions)[pick.index];
  if (!found.data || !question) return false;
  const { error } = await supabase.from("postgame_picked_questions").upsert(
    {
      session_id: sessionId,
      set_id: pick.setId,
      question_index: pick.index,
      scenario: found.data.scenario,
      team_id: found.data.team_id,
      player_id: found.data.player_id,
      question: question.question,
      intent: question.intent,
      checkpoint: found.data.checkpoint,
      snapshot: found.data.snapshot,
    },
    { onConflict: "session_id,set_id,question_index", ignoreDuplicates: true },
  );
  check(error, "Picking a question");
  return true;
}

const runView = (r: Tables<"postgame_runs">, now = Date.now()): RunView => ({
  id: r.id,
  trigger: r.trigger ?? "manual",
  checkpoint: checkpointOf(r.checkpoint),
  status: r.status === "running" && now - Date.parse(r.started_at) > STALE_RUN_MS ? "failed" : r.status,
  error: r.error ?? (r.status === "running" && now - Date.parse(r.started_at) > STALE_RUN_MS ? "api" : undefined),
  model: r.model ?? undefined,
  latencyMs: r.latency_ms ?? undefined,
  startedAt: r.started_at,
});

/** Her question runs for the session, newest first. */
export async function readRuns(supabase: Client, sessionId: string): Promise<RunView[]> {
  const { data, error } = await supabase
    .from("postgame_runs")
    .select("*")
    .eq("session_id", sessionId)
    .eq("kind", "questions")
    .order("started_at", { ascending: false })
    .limit(60);
  check(error, "Reading the runs");
  return (data ?? []).map((r) => runView(r));
}

export type StartedRun = { id: string; existing: boolean } | { retryAt?: string };

/**
 * Starts a run if she has runs left. For a checkpoint already claimed (by another check of the game), the run
 * that claimed it, with nothing taken.
 */
export async function startRun(
  supabase: Client,
  run: {
    sessionId: string;
    kind: RunKind;
    trigger?: RunView["trigger"];
    checkpoint?: SetCheckpoint;
    model: string;
  },
): Promise<StartedRun> {
  const { data, error } = await supabase
    .rpc("start_postgame_run", {
      session: run.sessionId,
      run_kind: run.kind,
      run_trigger: run.trigger ?? null,
      run_checkpoint: run.checkpoint ?? null,
      model_id: run.model,
    })
    .single();
  check(error, "Starting a post-game run");
  if (!data?.run_id) return { retryAt: data?.retry_at ?? undefined };
  return { id: data.run_id, existing: data.existing };
}

export async function finishRun(
  supabase: Client,
  runId: string,
  end: { status: "done" | "failed"; error?: string; model?: string; latencyMs: number },
): Promise<void> {
  const { error } = await supabase.rpc("finish_postgame_run", {
    run: runId,
    run_status: end.status,
    run_error: end.error ?? null,
    model_id: end.model ?? null,
    latency: Math.round(end.latencyMs),
  });
  if (error) console.error(`Finishing post-game run ${runId} failed`, error.message);
}

/** Gives back a run the provider turned away before it wrote anything (the database checks it is hers). */
export async function refundRun(supabase: Client, runId: string): Promise<void> {
  const { error } = await supabase.rpc("refund_postgame_run", { run: runId });
  if (error) console.error(`Refunding post-game run ${runId} failed`, error.message);
}

async function readQuota(supabase: Client, kind: RunKind): Promise<PostgameQuota> {
  const { data, error } = await supabase.rpc("postgame_quota", { run_kind: kind }).single();
  check(error, "Reading the post-game quota");
  return { hourLeft: data!.hour_left, dayLeft: data!.day_left, retryAt: data!.retry_at ?? undefined };
}

/** Her runs left of every kind, for the page to show before she runs out. */
export async function readUsage(supabase: Client): Promise<Usage> {
  const kinds = Object.keys(POSTGAME_LIMITS) as RunKind[];
  const quotas = await Promise.all(kinds.map((kind) => readQuota(supabase, kind)));
  return Object.fromEntries(kinds.map((kind, i) => [kind, quotas[i]])) as Usage;
}

/** Her sessions, for the tab: by game. */
export async function readSessions(
  supabase: Client,
): Promise<Map<string, SessionView & { gameId: string; createdAt: string }>> {
  const { data, error } = await supabase
    .from("postgame_sessions")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);
  check(error, "Reading the post-game sessions");
  return new Map(
    (data ?? []).map((r) => [r.game_id, { ...sessionView(r), gameId: r.game_id, createdAt: r.created_at }]),
  );
}

const translationView = (r: Tables<"postgame_translations">): TranslationView => ({
  id: r.id,
  playerId: r.player_id ?? undefined,
  input: r.input,
  status: r.status,
  source: r.source,
  paragraphs: Array.isArray(r.paragraphs)
    ? (r.paragraphs as { en?: unknown; zh?: unknown }[]).map((p) => ({
        en: typeof p?.en === "string" ? p.en : "",
        zh: typeof p?.zh === "string" ? siteZhNames(p.zh, { players: r.player_id ? [r.player_id] : [] }) : "",
      }))
    : [],
  model: r.model ?? undefined,
  createdAt: r.created_at,
});

export async function readTranslations(supabase: Client, sessionId: string): Promise<TranslationView[]> {
  const { data, error } = await supabase
    .from("postgame_translations")
    .select("*")
    .eq("session_id", sessionId)
    .order("created_at", { ascending: false })
    .limit(20);
  check(error, "Reading the translations");
  return (data ?? []).map(translationView);
}

/**
 * Saves a translated answer: a new one, or the pending one (`pendingId`) now translated. Saved as pending (no
 * Chinese yet) when `paragraphs` is undefined: the provider turned it away, to translate later.
 */
export async function saveTranslation(
  supabase: Client,
  sessionId: string,
  t: {
    pendingId?: string;
    playerId?: string;
    input: "paste" | "audio";
    source: string;
    paragraphs?: { en: string; zh: string }[];
    model?: string;
    transcribeModel?: string;
  },
): Promise<TranslationView> {
  const done = t.paragraphs
    ? {
        status: "done" as const,
        zh: t.paragraphs.map((p) => p.zh).join("\n\n"),
        paragraphs: t.paragraphs,
        model: t.model ?? null,
      }
    : { status: "pending" as const, zh: "", paragraphs: [], model: null };
  const { data, error } = t.pendingId
    ? await supabase
        .from("postgame_translations")
        .update({ ...done, player_id: t.playerId ?? null })
        .eq("id", t.pendingId)
        .eq("session_id", sessionId)
        .select("*")
        .single()
    : await supabase
        .from("postgame_translations")
        .insert({
          session_id: sessionId,
          player_id: t.playerId ?? null,
          input: t.input,
          source: t.source,
          ...done,
          transcribe_model: t.transcribeModel ?? null,
        })
        .select("*")
        .single();
  check(error, "Saving the translation");
  return translationView(data!);
}

/** Her interview style; the empty one when she has none (or before migration 0019). */
export async function readStyleOf(supabase: Client): Promise<InterviewStyle> {
  const { data, error } = await supabase.from("interview_styles").select("description, examples").maybeSingle();
  if (error && isMissingSchema(error.code)) return readStyle(null);
  check(error, "Reading the interview style");
  return readStyle(data);
}

export async function saveStyleOf(supabase: Client, style: InterviewStyle): Promise<void> {
  const { error } = await supabase
    .from("interview_styles")
    .upsert(
      { description: style.description, examples: style.examples, updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
  check(error, "Saving the interview style");
}
