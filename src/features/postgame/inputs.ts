/**
 * What she sends on the post-game page and in her interview style, validated the same way in the browser and on
 * the server. Shared by both, so nothing here may be server only. Unit tested in tests/unit/postgame-inputs.test.ts.
 */
import { z } from "zod";

/** Players she can submit to PR, per team. The database holds the same limit (migration 0019). */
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

export type Phase = "shortlisting" | "awaiting_pr" | "confirmed" | "fallback" | "done";

export const phaseSchema = z.discriminatedUnion("phase", [
  z.object({ gameId: id, phase: z.literal("confirmed"), teamId, playerId: id }),
  z.object({ gameId: id, phase: z.enum(["shortlisting", "awaiting_pr", "fallback", "done"]) }),
]);

export const generateSchema = z.object({
  teamId,
  /** Only this player (PR just confirmed them); else every shortlisted player and the team. */
  playerId: id.optional(),
  trigger: z.enum(["manual", "confirm"]).default("manual"),
});

export const translateSchema = z.object({
  source: z.string().trim().min(1).max(SOURCE_MAX),
  input: z.enum(["paste", "audio"]).default("paste"),
  playerId: id.optional(),
  transcribeModel: z.string().max(100).optional(),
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
