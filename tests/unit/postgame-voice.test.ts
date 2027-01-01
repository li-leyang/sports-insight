import { describe, expect, it, vi } from "vitest";
import { systemPrompt } from "@/features/postgame/prompt";
import type { DraftSet } from "@/features/postgame/schema";
import { settleTeamVoice, teamVoice, voiceRetryNote } from "@/features/postgame/voice";

describe("a question in the team's voice", () => {
  it.each([
    "What is the mindset for these final moments on our home floor?",
    "We built a lead as large as 23. How did you hold on?",
    "How did the bench pick us up tonight?",
    "Was this win ours to lose?",
    "Did you guys have to dig deep and prove it to ourselves?",
    "WE were down 10. What changed?",
    "We're up 10 with 1:52 left: what's the message?",
    // The reporter watching, but the team's voice elsewhere in the question.
    "We saw our lead slip in the third. What happened?",
    "We've seen you guys do this before, but how did we let it get close?",
    // Seeing, said by the team.
    "We see ourselves as contenders: do you?",
  ])("is caught: %s", (q) => expect(teamVoice(q)).toBe(true));

  it.each([
    "Devin, what was going through your mind on that and-one?",
    "How did you guys withstand the Warriors' second-half storm?",
    "On your home floor, how big was that crowd?",
    "The Suns led by as many as 23: what changed in the fourth?",
    'Coach said "we never stopped believing": did you feel that in the huddle?',
    "You told the bench “that's us, that's our game”: what did you mean?",
    "Was it a usual night, or a power surge? Are you trusting the ourselvesque process?",
    // The reporter (and the room) watching: that "we" is the people asking.
    "We saw you attack the rim early. Was that the plan coming in?",
    "We've seen this lineup close games all month: what makes it work?",
    "We’ve seen you guys come back before. Did it feel different tonight?",
    "We have seen Devin take those shots all year: do you trust him there?",
    "We noticed you were limping after the third. How's the ankle?",
    "What we saw in the fourth looked like a different team: what changed?",
    "We all watched that dunk a dozen times already. What did it feel like?",
    "We heard the crowd chanting MVP. Did that get to you?",
  ])("is not flagged: %s", (q) => expect(teamVoice(q)).toBe(false));

  it("is a hard rule in the prompt: a neutral reporter, never we, our, us", () => {
    const system = systemPrompt();
    expect(system).toContain("neutral reporter");
    expect(system).toContain('"you guys", "your team" or by its name');
    expect(system).toContain('Never "we", "our", "us" or "ourselves" about a team');
  });
});

const q = (question: string) => ({ question, intent: "角度。" });
const player = (id: string, questions: string[]): DraftSet => ({
  scenario: "player",
  teamId: "21",
  playerId: id,
  questions: questions.map(q),
});
const team = (questions: string[]): DraftSet => ({ scenario: "team", teamId: "21", questions: questions.map(q) });
const asked = { players: [{ id: "1", teamId: "21" }], teams: [{ id: "21", abbreviation: "PHX" }] };
const clean = [
  "Q1, what were you feeling?",
  "Q2, how did you guys respond?",
  "Q3, what clicked?",
  "Q4, why?",
  "Q5, next?",
];
const answer = (sets: { scenario: string; team: string; playerId: string; questions: string[] }[]) =>
  JSON.stringify({ sets: sets.map((s) => ({ ...s, questions: s.questions.map(q) })) });
const label = (s: DraftSet) => s.playerId ?? `team ${s.teamId}`;

describe("settling the team's voice", () => {
  it("doesn't ask again when every question is neutral", async () => {
    const ask = vi.fn();
    const sets = [player("1", clean), team(clean)];
    expect(await settleTeamVoice({ sets, asked, known: new Set(), label, ask })).toEqual({
      sets,
      retried: [],
      dropped: 0,
    });
    expect(ask).not.toHaveBeenCalled();
  });

  it("asks once for just the sets in the team's voice, quoting them, and takes the clean ones back", async () => {
    const bad = ["How did we hold on?", ...clean.slice(1)];
    const ask = vi.fn(async () =>
      answer([
        { scenario: "player", team: "PHX", playerId: "1", questions: ["New, how did you hold on?", ...clean.slice(1)] },
      ]),
    );
    const settled = await settleTeamVoice({
      sets: [player("1", bad), team(clean)],
      asked,
      known: new Set(),
      label,
      ask,
    });
    expect(ask).toHaveBeenCalledTimes(1);
    const note = (ask.mock.calls[0] as unknown as [string])[0];
    expect(note).toContain("Write these sets again, in full: 1.");
    expect(note).toContain("- How did we hold on?");
    expect(note).not.toContain("Q2, how did you guys respond?");
    expect(settled.retried).toEqual(["1"]);
    expect(settled.dropped).toBe(0);
    expect(settled.sets[0].questions[0].question).toBe("New, how did you hold on?");
    expect(settled.sets[1]).toEqual(team(clean));
  });

  it("drops just the questions still in the team's voice after asking once", async () => {
    const bad = ["How did we hold on?", ...clean.slice(1), "Our crowd was loud: did you feel it?"];
    const ask = vi.fn(async () =>
      answer([{ scenario: "team", team: "PHX", playerId: "", questions: ["Still our night?", ...clean.slice(1)] }]),
    );
    const settled = await settleTeamVoice({ sets: [team(bad)], asked, known: new Set(), label, ask });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(settled.retried).toEqual(["team:21"]);
    // The new set is no worse (1 against 2): taken, and its one bad question dropped.
    expect(settled.dropped).toBe(1);
    expect(settled.sets[0].questions.map((x) => x.question)).toEqual(clean.slice(1));
  });

  it("keeps the first set when asking again failed or came back worse, minus its bad questions", async () => {
    const bad = ["How did we hold on?", ...clean.slice(1)];
    for (const ask of [
      vi.fn(async () => {
        throw new Error("busy");
      }),
      vi.fn(async () => undefined),
      vi.fn(async () => "not json"),
      vi.fn(async () =>
        answer([{ scenario: "player", team: "PHX", playerId: "1", questions: ["We?", "Us?", ...clean.slice(2)] }]),
      ),
    ]) {
      const settled = await settleTeamVoice({ sets: [player("1", bad)], asked, known: new Set(), label, ask });
      expect(settled.sets[0].questions.map((x) => x.question)).toEqual(clean.slice(1));
      expect(settled.dropped).toBe(1);
    }
  });

  it("drops a set left with no question", async () => {
    const settled = await settleTeamVoice({
      sets: [player("1", ["We?", "Our night?"]), team(clean)],
      asked,
      known: new Set(),
      label,
      ask: async () => undefined,
    });
    expect(settled.sets).toEqual([team(clean)]);
    expect(settled.dropped).toBe(2);
  });

  it("names the sets and tells the model how to ask instead", () => {
    const note = voiceRetryNote([player("1", ["Our win?", ...clean])], () => "Devin Booker (id 1)");
    expect(note).toBe(
      [
        "",
        "Write these sets again, in full: Devin Booker (id 1).",
        'Some of their questions spoke as the team ("we", "our", "us"), and a reporter is never part of the team:',
        "- Our win?",
        'Ask as a neutral reporter: the player is "you", the team is "you guys", "your team" or its name.',
      ].join("\n"),
    );
  });
});
