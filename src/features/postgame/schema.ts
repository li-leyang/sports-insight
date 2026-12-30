/**
 * What the model answers with at one moment, and how it is checked: in one answer, a set of 5-6 questions for
 * each player asked for (on either team) and one set about each team asked for and its standouts (for whoever PR
 * brings over), each question with its angle.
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
  /** The team's abbreviation ("PHX"): the player's team, or the team the set is about. */
  team: z.string().trim().default(""),
  /** The player's ESPN id for a player set; empty for a team set. */
  playerId: z.string().trim().default(""),
  questions,
});

/** Up to 3 players on each team and both teams' sets. */
const answerSchema = z.object({ sets: z.array(answerSet).min(1).max(10) });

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
          team: {
            type: "string",
            description: "The team's abbreviation as in <team_sets>: the player's team, or the team the set is about.",
          },
          playerId: {
            type: "string",
            description: "The player's id from <players>, or an empty string for a team set.",
          },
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
        required: ["scenario", "team", "playerId", "questions"],
      },
    },
  },
  required: ["sets"],
} as const;

export interface DraftSet {
  scenario: "player" | "team";
  teamId: string;
  playerId?: string;
  questions: Question[];
}

export type CheckedAnswer =
  | {
      ok: true;
      sets: DraftSet[];
      /** Players and teams asked for that have no set ("team:<id>" for a team): another model may do better. */
      missing: string[];
    }
  | { ok: false; error: string };

/**
 * The sets in a model's answer, checked: valid JSON in the schema, one set per player and per team asked for (the
 * rest dropped, each saved under the team it belongs to, whatever the model said), and each question's numbers
 * held against the data it was given. Fails when nothing asked for came back.
 */
export function checkAnswer(
  text: string,
  asked: { players: { id: string; teamId: string }[]; teams: { id: string; abbreviation: string }[] },
  known: Set<string>,
): CheckedAnswer {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "not_json" };
  }
  const parsed = answerSchema.safeParse(json);
  if (!parsed.success) return { ok: false, error: "schema" };
  const checked = (list: z.infer<typeof question>[]) => list.map((q) => withChecks(q, known));
  const sets: DraftSet[] = [];
  const missing: string[] = [];
  for (const { id, abbreviation } of asked.teams) {
    // By abbreviation, as asked; a model giving the id is understood too.
    const mine = (team: string) => team.toUpperCase() === abbreviation.toUpperCase() || team === id;
    const set = parsed.data.sets.find((s) => s.scenario === "team" && mine(s.team));
    if (set) sets.push({ scenario: "team", teamId: id, questions: checked(set.questions) });
    else missing.push(`team:${id}`);
  }
  for (const { id, teamId } of asked.players) {
    const set = parsed.data.sets.find((s) => s.scenario === "player" && s.playerId === id);
    if (set) sets.push({ scenario: "player", teamId, playerId: id, questions: checked(set.questions) });
    else missing.push(id);
  }
  if (!sets.length) return { ok: false, error: "no_sets" };
  return { ok: true, sets, missing };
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
