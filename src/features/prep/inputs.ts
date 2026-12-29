/**
 * The pregame prep form: what the journalist picks, validated the same way in the browser and on the server.
 * Shared by both, so nothing here may be server only.
 */
import { z } from "zod";

/** Monologue lengths, every 30 seconds from 1:00 to 5:00, or all of 1:00, 2:00, 3:00, 4:00 and 5:00. */
export const MONOLOGUE_LENGTHS = ["1:00", "1:30", "2:00", "2:30", "3:00", "3:30", "4:00", "4:30", "5:00"] as const;
export type MonologueLength = (typeof MONOLOGUE_LENGTHS)[number] | "all";
/** The versions written when she asks for every length. */
export const ALL_LENGTHS = ["1:00", "2:00", "3:00", "4:00", "5:00"] as const;

/** Preset scenes; she can add her own words to either. */
export const TONES = ["studio", "courtside"] as const;
export type Tone = (typeof TONES)[number];

export const INTERVIEWEES = ["homeBeat", "awayBeat", "analyst", "fans"] as const;
export type Interviewee = (typeof INTERVIEWEES)[number];

export const NOTES_MAX = 4000;
export const TONE_NOTE_MAX = 200;

export const prepInputSchema = z.object({
  length: z.enum([...MONOLOGUE_LENGTHS, "all"]),
  tone: z.enum(TONES),
  toneNote: z.string().trim().max(TONE_NOTE_MAX).default(""),
  interviewees: z
    .array(z.enum(INTERVIEWEES))
    .min(1)
    .max(INTERVIEWEES.length)
    // In a fixed order and once each, whatever order they were ticked in.
    .transform((list) => INTERVIEWEES.filter((i) => list.includes(i))),
  notes: z.string().trim().max(NOTES_MAX).default(""),
});

export type PrepInput = z.infer<typeof prepInputSchema>;

export const DEFAULT_INPUT: PrepInput = {
  length: "2:30",
  tone: "studio",
  toneNote: "",
  interviewees: ["homeBeat", "awayBeat", "analyst", "fans"],
  notes: "",
};

/** Saved inputs, or the defaults where an old or damaged row doesn't parse. */
export function readSavedInput(value: unknown): PrepInput {
  const parsed = prepInputSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_INPUT;
}

/** Seconds in a length such as "2:30". */
export function lengthSeconds(length: (typeof MONOLOGUE_LENGTHS)[number]): number {
  const [m, s] = length.split(":").map(Number);
  return m * 60 + s;
}

/**
 * Chinese characters for a spoken length, at the 200-240 a minute the template assumes: the range the
 * model aims for.
 */
export function characterRange(seconds: number): [number, number] {
  return [Math.round((seconds / 60) * 200), Math.round((seconds / 60) * 240)];
}
