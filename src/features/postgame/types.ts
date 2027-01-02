/**
 * The post-game page's data as the server hands it to the browser. Plain types, shared by both.
 */
import type { LiveMilestones } from "@/features/milestones/api";
import type { SetCheckpoint } from "./checkpoints";
import type { PrPick } from "./picks";
import type { Snapshot } from "./grounding";
import type { PostgameQuota, RunKind } from "./quota";
import type { Question } from "./schema";

export type Mode = "single" | "dual";

export interface SessionView {
  id: string;
  mode: Mode;
  /** The team she chose to interview; unset, the page follows the game (the team ahead, the winner once over). */
  interviewTeamId?: string;
  /** When she sent her players to PR, and whom; then the page waits for PR's answer. */
  prSent?: { at: string; players: string[] };
  /** The players PR assigned: one, or one on each team in a close game (picks.ts). */
  picks: PrPick[];
  /** When ESPN says the game ended. */
  endedAt?: string;
  /** When the interview was finished, by her or by itself 2 hours after the final. */
  doneAt?: string;
  doneBy?: "user" | "auto";
}

/** Her runs left of each kind, this hour and today. */
export type Usage = Record<RunKind, PostgameQuota>;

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

/**
 * A question she picked to ask, copied from its set when picked: it stays (for her summary) when the set is
 * replaced and deleted.
 */
export interface PickedQuestionView {
  id: string;
  setId: string;
  index: number;
  scenario: "player" | "team";
  teamId: string;
  playerId?: string;
  question: string;
  intent: string;
  checkpoint: SetCheckpoint;
  snapshot: Snapshot;
  pickedAt: string;
}

export interface RunView {
  id: string;
  trigger: "checkpoint" | "manual";
  checkpoint: SetCheckpoint;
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
  /** pending: saved when the free quota ran out, to translate later. */
  status: "done" | "pending";
  /** The answer as she pasted it (or as transcribed). */
  source: string;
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
  lines: Record<string, { pts: number; reb: number; ast: number; min: number; starter: boolean }>;
  endedAt?: string;
  fetchedAt: string;
}

/** What one check of the game returns. */
export interface PollResult {
  live?: LiveView;
  mode: Mode;
  session?: SessionView;
  usage?: Usage;
  /** Sets written since the `since` asked for (all, without one). */
  sets: QuestionSetView[];
  runs: RunView[];
  /** She has no question runs left: when the next frees up. */
  rateLimitedUntil?: string;
  /**
   * Milestones and records the game so far has reached, tied or broken, and what is close
   * (src/features/milestones). Left out when they took too long this time: the page keeps the last ones.
   */
  milestones?: LiveMilestones;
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
  | "quota_daily"
  | "provider_busy"
  | "too_long"
  | "count_mismatch"
  | "mic_denied"
  | "closed"
  | "api";
