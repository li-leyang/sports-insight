/**
 * Holds each take to the audio: the stretch at its time is transcribed on its own (by a second model, with no
 * idea what the first one wrote), and the take's quote must be in it, or at least what it is about. Pure, unit
 * tested in tests/unit/takes-verify.test.ts; the transcribing is in digest.ts.
 */

/** The stretch listened to again: from a little before the take's time to a minute and more after. */
export const WINDOW = { before: 20, after: 75 } as const;

/** Lowercase words without punctuation, accents or possessives: "Towns's" -> "towns", "Dončić" -> "doncic". */
export function wordsOf(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/['’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Speech fillers that transcripts keep or drop at will. */
const FILLERS = new Set(["uh", "um", "like", "you", "know", "i", "mean", "so", "and", "the", "a", "yeah", "oh"]);

/** The longest run of `a`'s words that `b` has in the same order (not necessarily next to each other). */
function commonInOrder(a: string[], b: string[]): number {
  let prev = new Array<number>(b.length + 1).fill(0);
  for (const word of a) {
    const row = [0];
    for (let j = 1; j <= b.length; j++) row[j] = word === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], row[j - 1]);
    prev = row;
  }
  return prev[b.length];
}

/**
 * Whether `quote` was said in `transcript` (the short stretch around the take): most of its words, fillers aside,
 * in order. A transcript and the model's quote differ in small ways ("gonna", a repeated word), so 80% is enough.
 */
export function quoteHeard(quote: string, transcript: string): boolean {
  const q = wordsOf(quote).filter((w) => !FILLERS.has(w));
  const t = wordsOf(transcript).filter((w) => !FILLERS.has(w));
  if (q.length < 2 || t.length === 0) return false;
  return commonInOrder(q, t) / q.length >= 0.8;
}

/**
 * Whether a player or team the take is about is named in `transcript`: a last name ("Towns"), a team's nickname
 * ("Knicks"), or a full name. Short or common words don't count.
 */
export function subjectHeard(names: string[], transcript: string): boolean {
  const said = new Set(wordsOf(transcript));
  const text = ` ${wordsOf(transcript).join(" ")} `;
  return names.some((name) => {
    const w = wordsOf(name);
    if (w.length === 0) return false;
    if (text.includes(` ${w.join(" ")} `)) return true;
    const last = w.at(-1)!;
    return last.length >= 4 && !["city", "state", "west", "east"].includes(last) && said.has(last);
  });
}

export type Check = "quote" | "subject" | "unchecked";

/**
 * What the check of a take found: its quote heard (kept), else what it is about heard (kept, without the quote),
 * else nothing (dropped: its time or its content can't be trusted). Without a transcript (the second model was
 * out of quota) the take is kept unchecked, without its quote.
 */
export function checkTake(
  take: { quote?: string; players: string[]; teams: string[] },
  transcript: string | undefined,
): { check: Check; keepQuote: boolean } | undefined {
  if (transcript === undefined) return { check: "unchecked", keepQuote: false };
  if (take.quote && quoteHeard(take.quote, transcript)) return { check: "quote", keepQuote: true };
  if (subjectHeard([...take.players, ...take.teams], transcript)) return { check: "subject", keepQuote: false };
  return undefined;
}
