import "server-only";

import { playerZhName } from "@/i18n/player-names";
import { getAllowedUser } from "@/lib/auth";
import { getLiveGameFetched, getRosterFetched } from "@/lib/espn/client";
import type { Fetched } from "@/lib/freshness";
import type { LiveGame, PlayerSummary } from "@/lib/nba/types";
import { isMissingSchema } from "@/lib/supabase/optional";
import { createClient } from "@/lib/supabase/server";
import { readStyle, type InterviewStyle } from "./inputs";
import { liveView } from "./poll";
import { interviewStatus, type InterviewStatus } from "./status";
import {
  ensureSession,
  NotReady,
  readNotes,
  readPicked,
  readRuns,
  readSets,
  readShortlist,
  readTranslations,
  readUsage,
} from "./store";
import type {
  LiveView,
  NoteView,
  PickedQuestionView,
  QuestionSetView,
  RunView,
  SessionView,
  ShortlistEntry,
  TranslationView,
  Usage,
} from "./types";

/** A player she can pick, as the page shows them. */
export interface RosterPlayer {
  id: string;
  name: string;
  jersey?: string;
  position?: string;
  headshot?: string;
  injuryStatus?: string;
  /** The site's Chinese name, when it has one. */
  zh?: string;
}

export interface PostgameData {
  session: SessionView;
  /** Where the interview stands as the page opens. */
  status: InterviewStatus;
  shortlist: ShortlistEntry[];
  notes: NoteView[];
  sets: QuestionSetView[];
  /** The questions she picked, kept apart from their sets. */
  picked: PickedQuestionView[];
  runs: RunView[];
  translations: TranslationView[];
  usage: Usage;
  live?: LiveView;
  /** Both rosters by team id; when ESPN's roster can't be read, those who have played. */
  rosters: Record<string, RosterPlayer[]>;
  rostersFetchedAt?: string;
}

const fromRoster = (p: PlayerSummary): RosterPlayer => ({
  id: p.id,
  name: p.name,
  jersey: p.jersey,
  position: p.position,
  headshot: p.headshot,
  injuryStatus: p.injuryStatus,
  zh: playerZhName(p.id),
});

/**
 * Everything the post-game page starts with: her session (made on the first visit), ticked players, notes, sets,
 * runs, translations and what she has left, the game as it stands and both rosters. `undefined` when the feature can't be
 * used (not signed in, or Supabase not configured); `"not_ready"` before migrations 0019 and 0021 are applied.
 */
export async function loadPostgame(
  gameId: string,
  teamIds: [string, string],
  scheduled: { state: "pre" | "in" | "post"; date: string },
): Promise<PostgameData | "not_ready" | undefined> {
  const [user, supabase] = await Promise.all([getAllowedUser(), createClient()]);
  if (!user || !supabase) return undefined;
  try {
    const [session, live, ...rosters] = await Promise.all([
      ensureSession(supabase, gameId),
      getLiveGameFetched(gameId).catch((error: unknown) => {
        console.error(`Reading the live game ${gameId} failed`, error);
        return undefined;
      }),
      ...teamIds.map((id) => getRosterFetched(id).catch(() => undefined)),
    ]);
    const [shortlist, notes, sets, picked, runs, translations, usage] = await Promise.all([
      readShortlist(supabase, session.id),
      readNotes(supabase, session.id),
      readSets(supabase, session.id),
      readPicked(supabase, session.id),
      readRuns(supabase, session.id),
      readTranslations(supabase, session.id),
      readUsage(supabase),
    ]);
    const game = live?.data;
    const played = (teamId: string) =>
      [game?.home, game?.away].find((s) => s?.teamId === teamId)?.players.map((p) => ({ ...p })) ?? [];
    return {
      session,
      status: interviewStatus(
        { state: game?.state ?? scheduled.state, date: scheduled.date, endedAt: game?.endedAt ?? session.endedAt },
        session,
        Date.now(),
      ),
      shortlist,
      notes,
      sets,
      picked,
      runs,
      translations,
      usage,
      live: game ? liveView(live as Fetched<LiveGame>) : undefined,
      rosters: Object.fromEntries(
        teamIds.map((id, i) => {
          const roster = rosters[i]?.data;
          const list: RosterPlayer[] = roster?.length
            ? roster.map(fromRoster)
            : played(id).map((p) => ({
                zh: playerZhName(p.id),
                id: p.id,
                name: p.name,
                jersey: p.jersey,
                position: p.position,
                headshot: p.headshot,
              }));
          return [id, list];
        }),
      ),
      rostersFetchedAt: rosters
        .map((r) => r?.fetchedAt)
        .filter(Boolean)
        .sort()[0],
    };
  } catch (error) {
    if (error instanceof NotReady) return "not_ready";
    throw error;
  }
}

/** Her interview style for Profile; `"not_ready"` before migrations 0019 and 0021, undefined when signed out. */
export async function loadStyle(): Promise<InterviewStyle | "not_ready" | undefined> {
  const [user, supabase] = await Promise.all([getAllowedUser(), createClient()]);
  if (!user || !supabase) return undefined;
  const { data, error } = await supabase.from("interview_styles").select("description, examples").maybeSingle();
  if (error && isMissingSchema(error.code)) return "not_ready";
  if (error) throw new Error(`Reading the interview style failed: ${error.message}`);
  return readStyle(data);
}
