/**
 * The post-game page's data as the server hands it to the browser. Plain types, shared by both.
 */
import type { SetCheckpoint } from "./checkpoints";
import type { Snapshot } from "./grounding";
import type { Phase } from "./inputs";
import type { Question } from "./schema";

export type Mode = "single" | "dual";

export interface SessionView {
  id: string;
  phase: Phase;
  mode: Mode;
  confirmed?: { playerId: string; teamId: string; at: string };
}

export interface ShortlistEntry {
  teamId: string;
  playerId: string;
  slot: number;
}

export interface NoteView {
  id: string;
  body: string;
  period?: number;
  clock?: string;
  homeScore?: number;
  awayScore?: number;
  state: "pre" | "in" | "post";
  createdAt: string;
}

export interface QuestionSetView {
  id: string;
  runId: string;
  scenario: "player" | "team";
  teamId: string;
  playerId?: string;
  checkpoint: SetCheckpoint;
  snapshot: Snapshot;
  questions: Question[];
  model?: string;
  createdAt: string;
}

export interface RunView {
  id: string;
  trigger: "checkpoint" | "manual" | "confirm";
  checkpoint: SetCheckpoint;
  teamId: string;
  status: "running" | "done" | "failed";
  error?: string;
  model?: string;
  latencyMs?: number;
  startedAt: string;
}

export interface TranslationView {
  id: string;
  playerId?: string;
  input: "paste" | "audio";
  paragraphs: { en: string; zh: string }[];
  model?: string;
  createdAt: string;
}

/** The game as the page shows it while polling: score, clock and where the checkpoints stand. */
export interface LiveView {
  state: "pre" | "in" | "post";
  period?: number;
  clock?: string;
  betweenPeriods: boolean;
  statusDetail: string;
  home: { id: string; abbreviation: string; score: number; winner?: boolean };
  away: { id: string; abbreviation: string; score: number; winner?: boolean };
  /** Who has played, with their points so far, by team id: for the stat line beside each pick. */
  lines: Record<string, { pts: number; reb: number; ast: number; min: number }>;
  fetchedAt: string;
}

/** What one check of the game returns. */
export interface PollResult {
  live?: LiveView;
  mode: Mode;
  /** Sets written since the `since` asked for (all, without one). */
  sets: QuestionSetView[];
  runs: RunView[];
  /** She has no question runs left: when the next frees up. */
  rateLimitedUntil?: string;
}

/** Why a request failed, for the page's words. */
export type PostgameError =
  | "not_configured"
  | "not_signed_in"
  | "not_ready"
  | "invalid"
  | "not_found"
  | "rate_limited"
  | "provider_quota"
  | "provider_busy"
  | "too_long"
  | "count_mismatch"
  | "mic_denied"
  | "api";
