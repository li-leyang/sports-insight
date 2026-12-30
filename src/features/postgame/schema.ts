/**
 * What the model answers with for one team at one checkpoint, and how it is checked: a set of 5-6 questions for
 * each player asked for, and one fallback set about the team and its standouts, each question with its angle.
 * Pure, shared by the server and the page, unit tested in tests/unit/postgame-schema.test.ts.
 */
import { z } from "zod";

export const QUESTIONS_MIN = 5;
export const QUESTIONS_MAX = 6;

/** Models like the em dash; the app writes a plain one ("the end - what made it"). */
const plainDashes = (text: string) => text.replace(/\s*\u2014\s*/g, " - ");

const question = z.object({
  question: z.string().trim().min(8).max(400).transform(plainDashes),
  intent: z.string().trim().min(3).max(240).transform(plainDashes),
});

export type Question = z.infer<typeof question> & {
  /** Numbers in it that aren't in the data the model was given: to check before asking. */
  check?: string[];
};

/** A model may write a seventh question; the first six are kept. Fewer than five fails. */
const questions = z
  .array(question)
  .transform((list) => list.slice(0, QUESTIONS_MAX))
  .pipe(z.array(question).min(QUESTIONS_MIN).max(QUESTIONS_MAX));

const answerSet = z.object({
  scenario: z.enum(["player", "team"]),
  /** The player's ESPN id for a player set; empty for the team. */
  playerId: z.string().trim().default(""),
  questions,
});

const answerSchema = z.object({ sets: z.array(answerSet).min(1).max(8) });

/** The same, as a JSON schema for the model's structured output. */
export const ANSWER_JSON_SCHEMA = {
  type: "object",
  properties: {
    sets: {
      type: "array",
      items: {
        type: "object",
        properties: {
          scenario: { type: "string", enum: ["player", "team"] },
          playerId: { type: "string", description: "The player's id from <players>, or an empty string for team." },
          questions: {
            type: "array",
            minItems: QUESTIONS_MIN,
            maxItems: QUESTIONS_MAX,
            items: {
              type: "object",
              properties: {
                question: { type: "string" },
                intent: { type: "string" },
              },
              required: ["question", "intent"],
            },
          },
        },
        required: ["scenario", "playerId", "questions"],
      },
    },
  },
  required: ["sets"],
} as const;

export interface DraftSet {
  scenario: "player" | "team";
  playerId?: string;
  questions: Question[];
}

export type CheckedAnswer =
  | {
      ok: true;
      sets: DraftSet[];
      /** Players asked for that have no set: another model may do better. */
      missing: string[];
    }
  | { ok: false; error: string };

/**
 * The sets in a model's answer, checked: valid JSON in the schema, the team set, one set per player asked for
 * (others dropped), and each question's numbers held against the data it was given.
 */
export function checkAnswer(text: string, players: string[], known: Set<string>): CheckedAnswer {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "not_json" };
  }
  const parsed = answerSchema.safeParse(json);
  if (!parsed.success) return { ok: false, error: "schema" };
  const team = parsed.data.sets.find((s) => s.scenario === "team");
  if (!team) return { ok: false, error: "no_team_set" };
  const sets: DraftSet[] = [{ scenario: "team", questions: team.questions.map((q) => withChecks(q, known)) }];
  for (const id of players) {
    const set = parsed.data.sets.find((s) => s.scenario === "player" && s.playerId === id);
    if (set) sets.push({ scenario: "player", playerId: id, questions: set.questions.map((q) => withChecks(q, known)) });
  }
  return { ok: true, sets, missing: players.filter((id) => !sets.some((s) => s.playerId === id)) };
}

/** Small numbers read as words in any question ("his 2nd tech", "4th quarter", "two free throws"). */
const ALWAYS_FINE = 5;

const UNITS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const NUMBER_WORDS = new RegExp(
  `\\b(?:(${TENS.join("|")})(?:[-\\s](${UNITS.slice(1, 10).join("|")}))?|(${UNITS.join("|")}))\\b`,
  "gi",
);

/**
 * The numbers in a text, in digits or in words: "31", "6-of-9" gives 6 and 9, "48.5" stays whole, "twenty-three"
 * gives 23, so a number the model spelled out is checked like any other.
 */
export function numbersIn(text: string): string[] {
  const digits = [...text.matchAll(/\d+(?:\.\d+)?/g)].map((m) => m[0]);
  const words = [...text.matchAll(NUMBER_WORDS)].map(([, tens, unit, alone]) =>
    String(
      tens
        ? (TENS.indexOf(tens.toLowerCase()) + 2) * 10 + (unit ? UNITS.indexOf(unit.toLowerCase()) : 0)
        : UNITS.indexOf(alone.toLowerCase()),
    ),
  );
  return [...digits, ...words];
}

/** A question with the numbers in it that the data doesn't have, if any. */
function withChecks(q: z.infer<typeof question>, known: Set<string>): Question {
  const check = [...new Set(numbersIn(`${q.question} ${q.intent}`))].filter(
    (n) => !known.has(n) && !(Number(n) <= ALWAYS_FINE && Number.isInteger(Number(n))),
  );
  return check.length ? { ...q, check } : q;
}

/** Saved questions, or none when a row doesn't parse (an old or damaged one). */
export function readQuestions(value: unknown): Question[] {
  const parsed = z.array(question.extend({ check: z.array(z.string()).optional() })).safeParse(value);
  return parsed.success ? parsed.data : [];
}
