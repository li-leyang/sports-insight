/**
 * The reporter is never part of the team: a question that says "we", "our" or "us" about it ("on our home floor",
 * "We built a lead") is in the team's voice. Such sets are asked for once more, and any question still in the
 * team's voice is dropped. Pure (the model call is passed in), unit tested in tests/unit/postgame-voice.test.ts.
 */
import { checkAnswer, type DraftSet } from "./schema";

/** Quoted speech: what someone said, in their own words, may say "we". */
const QUOTED = /"[^"]*"|“[^”]*”/g;
/**
 * The reporter (with the room, or the viewers) watching: "We saw you go to the rim", "we've seen this lineup",
 * "what we noticed". That "we" is the people asking, not the team; any other "we", "our" or "us" in the
 * question still counts ("We saw our lead slip" is in the team's voice).
 */
const WATCHING = /\bwe(?:['’]ve|\s+have|\s+all)?\s+(?:all\s+)?(?:saw|seen|noticed|watched|heard)\b/gi;
const FIRST_PLURAL = /\b(?:we|our|ours|us|ourselves)\b/i;

/**
 * True when a question speaks as the team: "we", "our", "ours", "us" or "ourselves", outside quoted speech and
 * outside the reporter's own "we saw", "we've seen", "we noticed".
 */
export function teamVoice(question: string): boolean {
  return FIRST_PLURAL.test(question.replace(QUOTED, " ").replace(WATCHING, " "));
}

const keyOf = (set: { scenario: string; teamId: string; playerId?: string }) =>
  set.scenario === "team" ? `team:${set.teamId}` : (set.playerId ?? "");

const voiced = (set: DraftSet) => set.questions.filter((q) => teamVoice(q.question)).length;

/** What the model is asked, once more, for the sets in the team's voice. */
export function voiceRetryNote(sets: DraftSet[], label: (set: DraftSet) => string): string {
  const lines = [
    "",
    `Write these sets again, in full: ${sets.map(label).join("; ")}.`,
    'Some of their questions spoke as the team ("we", "our", "us"), and a reporter is never part of the team:',
    ...sets.flatMap((s) => s.questions.filter((q) => teamVoice(q.question)).map((q) => `- ${q.question}`)),
    'Ask as a neutral reporter: the player is "you", the team is "you guys", "your team" or its name.',
  ];
  return lines.join("\n");
}

export interface VoiceSettled {
  sets: DraftSet[];
  /** The sets asked for again, by key ("team:<id>" for a team). */
  retried: string[];
  /** Questions dropped because they were still in the team's voice. */
  dropped: number;
}

/**
 * The sets with no question in the team's voice: the sets that had one are asked for once more (`ask` gets the
 * note to add to the prompt and gives the model's answer, or nothing), each replaced by its new one unless that is
 * worse, and any question still in the team's voice is dropped (a set left with none is dropped too).
 */
export async function settleTeamVoice(options: {
  sets: DraftSet[];
  asked: Parameters<typeof checkAnswer>[1];
  known: Set<string>;
  label: (set: DraftSet) => string;
  ask: (note: string) => Promise<string | undefined>;
}): Promise<VoiceSettled> {
  const { sets, asked, known, label, ask } = options;
  const bad = sets.filter((s) => voiced(s) > 0);
  if (!bad.length) return { sets, retried: [], dropped: 0 };
  let again: DraftSet[] = [];
  try {
    const text = await ask(voiceRetryNote(bad, label));
    const checked = text === undefined ? undefined : checkAnswer(text, asked, known);
    if (checked?.ok) again = checked.sets;
  } catch {
    // Asked once: what is still in the team's voice is dropped below.
  }
  let dropped = 0;
  const settled = sets.flatMap((set) => {
    const redo = voiced(set) ? again.find((a) => keyOf(a) === keyOf(set)) : undefined;
    const use = redo && voiced(redo) <= voiced(set) ? redo : set;
    const questions = use.questions.filter((q) => !teamVoice(q.question));
    dropped += use.questions.length - questions.length;
    return questions.length ? [{ ...use, questions }] : [];
  });
  return { sets: settled, retried: bad.map(keyOf), dropped };
}
