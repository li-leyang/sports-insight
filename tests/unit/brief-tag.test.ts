import { describe, expect, it } from "vitest";
import { tagItem } from "@/features/brief/tag";
import { lex } from "../support/nba-lexicon";

const teamOf = (id: string) => ({ "3975": "9", "3978": "7", "6606": "22" })[id];

describe("tagItem", () => {
  it("tags the players and teams a title names, the title's first", () => {
    const tags = tagItem(
      { title: "Warriors' Stephen Curry to have MRI on hyperextended knee", summary: "DeMar DeRozan was waived." },
      lex,
      {},
      { teamOf },
    );
    expect(tags?.players.slice(0, 2)).toEqual(["3975", "3978"]);
    expect(tags?.teams[0]).toBe("9");
    // DeRozan's team comes along with him.
    expect(tags?.teams).toContain("7");
  });

  it("adds ESPN's tags after the names it found", () => {
    const tags = tagItem({ title: "Damian Lillard Upgraded To Questionable" }, lex, { players: ["1"], teams: ["22"] });
    expect(tags?.players).toEqual(["6606", "1"]);
    expect(tags?.teams).toEqual(["22"]);
  });

  it("counts a weak team name in an NBA feed's title", () => {
    expect(tagItem({ title: "Heat rally late to win again" }, lex)?.teams).toEqual(["14"]);
  });

  it("drops an item of a mixed feed that names no NBA team or player", () => {
    const strict = { strict: true };
    expect(tagItem({ title: "Heat wave grips Texas ahead of the weekend" }, lex, {}, strict)).toBeUndefined();
    expect(tagItem({ title: "Patrick Mahomes leads Chiefs past Broncos" }, lex, {}, strict)).toBeUndefined();
    expect(tagItem({ title: "LeBron James sits out vs. Kings" }, lex, {}, strict)?.players).toEqual(["1966"]);
  });
});
