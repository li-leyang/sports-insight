import { describe, expect, it } from "vitest";
import { checkAnswer, numbersIn, readQuestions } from "@/features/postgame/schema";

const q = (question: string, intent = "The angle.") => ({ question, intent });
const five = (tag: string) => [1, 2, 3, 4, 5].map((n) => q(`${tag} question number ${n}?`));

describe("post-game answer check", () => {
  it("takes the team set and one set per player asked for, dropping the rest", () => {
    const answer = JSON.stringify({
      sets: [
        { scenario: "player", playerId: "b", questions: five("Booker") },
        { scenario: "team", playerId: "", questions: five("Team") },
        { scenario: "player", playerId: "stranger", questions: five("Who") },
      ],
    });
    const checked = checkAnswer(answer, ["b", "m"], new Set());
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(checked.sets.map((s) => [s.scenario, s.playerId])).toEqual([
      ["team", undefined],
      ["player", "b"],
    ]);
    expect(checked.missing).toEqual(["m"]);
  });

  it("needs 5 or 6 questions, keeping the first 6 of more", () => {
    const seven = [...five("x"), q("The sixth question?"), q("Seven, one too many?")];
    const ok = checkAnswer(
      JSON.stringify({ sets: [{ scenario: "team", playerId: "", questions: seven }] }),
      [],
      new Set(),
    );
    expect(ok.ok && ok.sets[0].questions.length).toBe(6);
    const four = five("x").slice(0, 4);
    expect(
      checkAnswer(JSON.stringify({ sets: [{ scenario: "team", playerId: "", questions: four }] }), [], new Set()),
    ).toEqual({
      ok: false,
      error: "schema",
    });
  });

  it("fails on what isn't JSON, on the wrong shape, and without a team set", () => {
    expect(checkAnswer("Sure! Here are your questions", [], new Set())).toEqual({ ok: false, error: "not_json" });
    expect(checkAnswer(JSON.stringify({ sets: [{ scenario: "coach", questions: five("x") }] }), [], new Set())).toEqual(
      {
        ok: false,
        error: "schema",
      },
    );
    expect(
      checkAnswer(
        JSON.stringify({ sets: [{ scenario: "team", playerId: "", questions: [{ question: "Hi?" }] }] }),
        [],
        new Set(),
      ).ok,
    ).toBe(false);
    expect(
      checkAnswer(
        JSON.stringify({ sets: [{ scenario: "player", playerId: "b", questions: five("x") }] }),
        ["b"],
        new Set(),
      ),
    ).toEqual({ ok: false, error: "no_team_set" });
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
      JSON.stringify({ sets: [{ scenario: "team", playerId: "", questions }] }),
      [],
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
      JSON.stringify({ sets: [{ scenario: "team", playerId: "", questions }] }),
      [],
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
