import { describe, expect, it } from "vitest";
import { checkAnswer, numbersIn, readQuestions } from "@/features/postgame/schema";

const q = (question: string, intent = "The angle.") => ({ question, intent });
const five = (tag: string) => [1, 2, 3, 4, 5].map((n) => q(`${tag} question number ${n}?`));

const PHX = { id: "21", abbreviation: "PHX" };
const GS = { id: "9", abbreviation: "GS" };
/** Asked for the PHX team set only. */
const teamOnly = { players: [], teams: [PHX] };

describe("post-game answer check", () => {
  it("splits one answer for both teams into a set per player and per team, dropping the rest", () => {
    const answer = JSON.stringify({
      sets: [
        { scenario: "player", team: "PHX", playerId: "b", questions: five("Booker") },
        { scenario: "team", team: "PHX", playerId: "", questions: five("Suns") },
        { scenario: "player", team: "GS", playerId: "w", questions: five("Williams") },
        // A model giving the team's id instead of its abbreviation is understood.
        { scenario: "team", team: "9", playerId: "", questions: five("Warriors") },
        { scenario: "player", team: "PHX", playerId: "stranger", questions: five("Who") },
      ],
    });
    const checked = checkAnswer(
      answer,
      {
        players: [
          { id: "b", teamId: "21" },
          { id: "m", teamId: "21" },
          // Saved under his own team, whatever the model said.
          { id: "w", teamId: "9" },
        ],
        teams: [PHX, GS],
      },
      new Set(),
    );
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(checked.sets.map((s) => [s.scenario, s.teamId, s.playerId])).toEqual([
      ["team", "21", undefined],
      ["team", "9", undefined],
      ["player", "21", "b"],
      ["player", "9", "w"],
    ]);
    expect(checked.missing).toEqual(["m"]);
  });

  it("names a missing team set, and fails when nothing asked for came back", () => {
    const answer = JSON.stringify({ sets: [{ scenario: "player", team: "PHX", playerId: "b", questions: five("x") }] });
    const checked = checkAnswer(answer, { players: [{ id: "b", teamId: "21" }], teams: [PHX] }, new Set());
    expect(checked.ok && checked.missing).toEqual(["team:21"]);
    expect(checkAnswer(answer, { players: [], teams: [GS] }, new Set())).toEqual({ ok: false, error: "no_sets" });
  });

  it("needs 5 or 6 questions, keeping the first 6 of more", () => {
    const seven = [...five("x"), q("The sixth question?"), q("Seven, one too many?")];
    const ok = checkAnswer(
      JSON.stringify({ sets: [{ scenario: "team", team: "PHX", playerId: "", questions: seven }] }),
      teamOnly,
      new Set(),
    );
    expect(ok.ok && ok.sets[0].questions.length).toBe(6);
    const four = five("x").slice(0, 4);
    expect(
      checkAnswer(
        JSON.stringify({ sets: [{ scenario: "team", team: "PHX", playerId: "", questions: four }] }),
        teamOnly,
        new Set(),
      ),
    ).toEqual({
      ok: false,
      error: "schema",
    });
  });

  it("fails on what isn't JSON and on the wrong shape", () => {
    expect(checkAnswer("Sure! Here are your questions", teamOnly, new Set())).toEqual({ ok: false, error: "not_json" });
    expect(
      checkAnswer(JSON.stringify({ sets: [{ scenario: "coach", questions: five("x") }] }), teamOnly, new Set()),
    ).toEqual({ ok: false, error: "schema" });
    expect(
      checkAnswer(
        JSON.stringify({ sets: [{ scenario: "team", team: "PHX", playerId: "", questions: [{ question: "Hi?" }] }] }),
        teamOnly,
        new Set(),
      ).ok,
    ).toBe(false);
  });

  it("marks numbers the data didn't have, beyond small ones", () => {
    const questions = [
      q("You had 32 points tonight, what clicked?"),
      q("That 12-2 run in the 4th quarter, what changed?"),
      q("You hit 7 threes, a career high?"),
      q("Two free throws to seal it, what were you thinking?"),
      q("Take me through the last 5 minutes."),
    ];
    const checked = checkAnswer(
      JSON.stringify({ sets: [{ scenario: "team", team: "PHX", playerId: "", questions }] }),
      teamOnly,
      new Set(["32", "12"]),
    );
    expect(checked.ok && checked.sets[0].questions.map((x) => x.check)).toEqual([
      undefined,
      undefined,
      ["7"],
      undefined,
      undefined,
    ]);
    expect(numbersIn("6-of-9 and 48.5%")).toEqual(["6", "9", "48.5"]);
    // Spelled out, they are checked the same.
    expect(numbersIn("A twenty-three point lead, seventeen in the first, plus-twenty-two, Forty")).toEqual([
      "23",
      "17",
      "22",
      "40",
    ]);
  });

  it("marks a spelled-out number the data lacks, and writes plain dashes", () => {
    const questions = [
      q("You held on at the very end\u2014what made it so hard?"),
      q("Seventeen in the first quarter: what got you going?"),
      q("Thirty-one points tonight, what clicked?"),
      q("How did the bench lift you?"),
      q("What did you tell him at the buzzer?"),
    ];
    const checked = checkAnswer(
      JSON.stringify({ sets: [{ scenario: "team", team: "PHX", playerId: "", questions }] }),
      teamOnly,
      new Set(["17"]),
    );
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    const [first, second, third] = checked.sets[0].questions;
    expect(first.question).toBe("You held on at the very end - what made it so hard?");
    expect(second.check).toBeUndefined();
    expect(third.check).toEqual(["31"]);
  });

  it("reads saved questions back, or none from a damaged row", () => {
    expect(readQuestions([{ question: "What changed at halftime?", intent: "Momentum.", check: ["7"] }])).toEqual([
      { question: "What changed at halftime?", intent: "Momentum.", check: ["7"] },
    ]);
    expect(readQuestions({ nope: true })).toEqual([]);
  });
});
