/**
 * What the model is asked to return for an episode, how its answer is checked, and the takes as stored
 * (episode_takes.takes, supabase/migrations/0018_commentator_takes.sql). Pure, unit tested in
 * tests/unit/takes-schema.test.ts.
 *
 * The answer is held to the audio: a take needs a time in the episode, a quote must be short (and is checked
 * against the audio later, verify.ts), summaries are one or two sentences, and anything malformed is dropped
 * rather than repaired.
 */
import { z } from "zod";

/** At most this many takes per episode are kept. */
export const MAX_TAKES = 6;
/** A quote longer than this is not a quote but a transcript excerpt: it is dropped. */
export const MAX_QUOTE_WORDS = 25;
const MAX_QUOTE_CHARS = 200;

/** The JSON Schema the model answers in (Gemini's structured output, `responseJsonSchema`). */
export const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    nba: { type: "boolean", description: "Whether the audio discusses the NBA at all." },
    takes: {
      type: "array",
      maxItems: MAX_TAKES,
      items: {
        type: "object",
        properties: {
          speaker: {
            type: "string",
            description: "Full name of who voices the take, only when clearly identifiable; otherwise empty.",
          },
          players: { type: "array", items: { type: "string" }, description: "Full English names of NBA players." },
          teams: { type: "array", items: { type: "string" }, description: "Full English names of NBA teams." },
          summary_zh: { type: "string", description: "One or two sentences in Simplified Chinese." },
          summary_en: { type: "string", description: "The same in English." },
          quote: { type: "string", description: `Exact words from the audio, at most ${MAX_QUOTE_WORDS}; or empty.` },
          timestamp: { type: "string", description: "Where the take starts in the audio: MM:SS or H:MM:SS." },
          strong: { type: "boolean", description: "A bold, headline-worthy claim." },
        },
        required: ["speaker", "players", "teams", "summary_zh", "summary_en", "quote", "timestamp", "strong"],
      },
    },
  },
  required: ["nba", "takes"],
} as const;

const modelTake = z.object({
  speaker: z.string().default(""),
  players: z.array(z.string()).default([]),
  teams: z.array(z.string()).default([]),
  summary_zh: z.string(),
  summary_en: z.string(),
  quote: z.string().default(""),
  timestamp: z.string(),
  strong: z.boolean().default(false),
});

export const modelAnswer = z.object({ nba: z.boolean(), takes: z.array(z.unknown()) });

/** A take as stored and shown. */
export const storedTake = z.object({
  /** Who said it, when the audio makes that clear; else the show is credited. */
  speaker: z.string().max(80).optional(),
  /** ESPN ids of the players and teams it is about. */
  players: z.array(z.string()).max(8),
  teams: z.array(z.string()).max(6),
  /** The names as the model wrote them, for a name the matcher doesn't know. */
  names: z.array(z.string().max(80)).max(10),
  zh: z.string().min(1).max(240),
  en: z.string().min(1).max(500),
  quote: z.string().max(MAX_QUOTE_CHARS).optional(),
  /** Seconds from the start of the episode. */
  at: z.number().int().nonnegative(),
  strong: z.boolean(),
  /** How the time was confirmed against the audio: its quote was heard there, or what it is about was. */
  check: z.enum(["quote", "subject", "unchecked"]),
});
export type StoredTake = z.infer<typeof storedTake>;

/** A take as the model gave it, cleaned up, before it is checked and tagged. */
export interface DraftTake {
  speaker?: string;
  players: string[];
  teams: string[];
  zh: string;
  en: string;
  quote?: string;
  at: number;
  strong: boolean;
}

/** "03:38", "1:02:05", "62:05" -> seconds; undefined for anything else. */
export function parseTimestamp(value: string): number | undefined {
  const m = value.trim().match(/^(?:(\d{1,2}):)?(\d{1,3}):(\d{2})(?:\.\d+)?$/);
  if (!m) return undefined;
  const [h, min, s] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3])];
  if (s >= 60 || (m[1] !== undefined && min >= 60)) return undefined;
  return h * 3600 + min * 60 + s;
}

/** Seconds -> "3:38", "1:02:05". */
export function formatTimestamp(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** A name as a person's: letters, spaces, dots, apostrophes and hyphens, two to five words. */
const PERSON = /^[\p{L}\p{N}][\p{L}.'’-]*(?: [\p{L}][\p{L}.'’-]*){1,4}$/u;

/**
 * The speaker as the brief credits them: the hosts' on-air names made full ("Windy" -> "Brian Windhorst"), a
 * full name otherwise, and nobody for a role ("the host", "caller") or a guess.
 */
export function speakerName(raw: string, aliases: Record<string, string> = {}): string | undefined {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return undefined;
  const alias = Object.entries(aliases).find(([a]) => a.toLowerCase() === name.toLowerCase());
  if (alias) return alias[1];
  if (name.length > 60 || !PERSON.test(name)) return undefined;
  if (/\b(host|guest|caller|unknown|speaker|panel|analyst|co-host)\b/i.test(name)) return undefined;
  return name;
}

const clean = (s: string) =>
  s
    .trim()
    .replace(/\s+/g, " ")
    // The site writes a plain dash where a model may put a long one.
    .replace(/\s*[—–]+\s*/g, " - ");
const cleanQuote = (s: string) =>
  clean(s)
    .replace(/^["“”'‘’]+|["“”'‘’]+$/g, "")
    .trim();

/**
 * The model's answer as drafts: each take with a time in the episode (within its length, when known), summaries
 * of sensible length, and a quote only when it is short. Everything else is dropped. Two takes at the same time
 * are one. Undefined when the answer isn't the asked-for JSON at all.
 */
export function draftTakes(
  answer: unknown,
  { durationSeconds, aliases }: { durationSeconds?: number; aliases?: Record<string, string> } = {},
): { nba: boolean; takes: DraftTake[]; dropped: number } | undefined {
  const parsed = modelAnswer.safeParse(answer);
  if (!parsed.success) return undefined;
  const takes: DraftTake[] = [];
  let dropped = 0;
  for (const raw of parsed.data.takes) {
    const t = modelTake.safeParse(raw);
    const at = t.success ? parseTimestamp(t.data.timestamp) : undefined;
    const zh = t.success ? clean(t.data.summary_zh) : "";
    const en = t.success ? clean(t.data.summary_en) : "";
    const ok =
      t.success &&
      at !== undefined &&
      (durationSeconds === undefined || at <= durationSeconds + 30) &&
      zh.length >= 6 &&
      zh.length <= 240 &&
      en.length >= 15 &&
      en.length <= 500 &&
      !takes.some((x) => Math.abs(x.at - at) < 5);
    if (!ok || !t.success || at === undefined) {
      dropped++;
      continue;
    }
    const quote = cleanQuote(t.data.quote);
    takes.push({
      speaker: speakerName(t.data.speaker, aliases),
      players: [...new Set(t.data.players.map(clean).filter(Boolean))].slice(0, 6),
      teams: [...new Set(t.data.teams.map(clean).filter(Boolean))].slice(0, 4),
      zh,
      en,
      quote:
        quote && wordCount(quote) <= MAX_QUOTE_WORDS && quote.length <= MAX_QUOTE_CHARS && wordCount(quote) >= 3
          ? quote
          : undefined,
      at,
      strong: t.data.strong,
    });
  }
  const kept = takes.sort((a, b) => a.at - b.at).slice(0, MAX_TAKES);
  return { nba: parsed.data.nba && kept.length > 0, takes: kept, dropped: dropped + takes.length - kept.length };
}

/** A stored digest's takes, as read back: anything that doesn't fit is left out. */
export function storedTakes(value: unknown): StoredTake[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((t) => {
    const parsed = storedTake.safeParse(t);
    if (!parsed.success) return [];
    // Digests written before the dash rule (clean) get it on the way out.
    const dash = (s: string) => s.replace(/\s*[—–]+\s*/g, " - ");
    return [{ ...parsed.data, zh: dash(parsed.data.zh), en: dash(parsed.data.en) }];
  });
}
