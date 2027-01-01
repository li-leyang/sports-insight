/**
 * What she sends on the post-game page and in her interview style, validated the same way in the browser and on
 * the server. Shared by both, so nothing here may be server only. Unit tested in tests/unit/postgame-inputs.test.ts.
 */
import { z } from "zod";

/** Players she can tick for questions (and submit to PR), per team. The database holds the same limit (0019). */
export const SHORTLIST_MAX = 3;
export const NOTE_MAX = 500;
/** About 3,000 words: a long answer, well past what one player says in one go. */
export const SOURCE_MAX = 20_000;
export const STYLE_DESCRIPTION_MAX = 2000;
export const STYLE_EXAMPLES_MAX = 20;
export const EXAMPLE_FIELD_MAX = 600;
export const EXAMPLE_ANSWER_MAX = 1500;

/** A recording at about 32 kbps: 5 minutes is about 1.2 MB, well under the 4.5 MB a request may carry. */
export const RECORDING_MAX_SECONDS = 300;
export const RECORDING_BITS_PER_SECOND = 32_000;
/** The most audio the server takes, whatever the browser made of the bitrate. */
export const AUDIO_MAX_BYTES = 4 * 1024 * 1024;

const id = z.string().regex(/^\d{1,20}$/);
const teamId = z.string().regex(/^\d{1,4}$/);

export const noteSchema = z.object({
  gameId: id,
  body: z.string().trim().min(1).max(NOTE_MAX),
});

export const shortlistSchema = z.object({
  gameId: id,
  teamId,
  playerId: id,
  on: z.boolean(),
});

/** The team she interviews; null goes back to following the game (the team ahead). */
export const interviewTeamSchema = z.object({ gameId: id, teamId: teamId.nullable() });

/** The player PR assigned, or none. */
export const prPickSchema = z.object({
  gameId: id,
  /** PR's pick to set, or a pick to drop; neither clears them all. */
  set: z.object({ teamId, playerId: id }).optional(),
  /** The page showed a close game: the pick set joins the other team's, one on each (picks.ts). */
  two: z.boolean().default(false),
  drop: id.optional(),
});

/** She sent her players to PR (or takes that back, to send again). */
export const prSentSchema = z.object({ gameId: id, sent: z.boolean() });

/** A question she picks to ask (or takes back): its set and its place in it. */
export const pickSchema = z.object({
  gameId: id,
  setId: z.uuid(),
  index: z.number().int().min(0).max(7),
  on: z.boolean(),
});

/** She finished the interview (or opened it again). */
export const doneSchema = z.object({ gameId: id, done: z.boolean() });

/**
 * Her "Generate": every ticked player on both teams and the teams' own questions, in one go. `force` writes them
 * again even when nothing has changed since the last ones.
 */
export const generateSchema = z.object({
  force: z.boolean().default(false),
  /** Only these players (PR's pick, just confirmed): no team questions. */
  players: z.array(id).min(1).max(2).optional(),
});

export const translateSchema = z.object({
  source: z.string().trim().min(1).max(SOURCE_MAX),
  input: z.enum(["paste", "audio"]).default("paste"),
  playerId: id.optional(),
  transcribeModel: z.string().max(100).optional(),
  /** A pending answer (saved when the free quota ran out), translated now. */
  pendingId: z.uuid().optional(),
});

const example = z.object({
  context: z.string().trim().max(EXAMPLE_FIELD_MAX).default(""),
  question: z.string().trim().min(1).max(EXAMPLE_FIELD_MAX),
  answer: z.string().trim().max(EXAMPLE_ANSWER_MAX).default(""),
});
export type StyleExample = z.infer<typeof example>;

export const styleSchema = z.object({
  description: z.string().trim().max(STYLE_DESCRIPTION_MAX).default(""),
  examples: z.array(example).max(STYLE_EXAMPLES_MAX).default([]),
});
export type InterviewStyle = z.infer<typeof styleSchema>;

export const EMPTY_STYLE: InterviewStyle = { description: "", examples: [] };

/** A saved style, or none where an old or damaged row doesn't parse. */
export function readStyle(value: { description?: unknown; examples?: unknown } | null | undefined): InterviewStyle {
  const parsed = styleSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : EMPTY_STYLE;
}

/** The free slot on a team's shortlist (1 to 3), or undefined when it is full. */
export function freeSlot(taken: number[]): number | undefined {
  for (let slot = 1; slot <= SHORTLIST_MAX; slot++) if (!taken.includes(slot)) return slot;
  return undefined;
}
