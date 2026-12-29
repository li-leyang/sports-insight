import { describe, expect, it } from "vitest";
import { episodeTags, tagTake } from "@/features/brief/takes/tag";
import { lex, teamOf } from "../support/nba-lexicon";

describe("tagging takes with ESPN ids", () => {
  it("matches the names the model gave", () => {
    expect(
      tagTake(
        {
          players: ["Karl-Anthony Towns"],
          teams: ["New York Knicks"],
        },
        lex,
      ),
    ).toEqual({ players: ["3136195"], teams: ["18"] });
  });

  it("takes a team's everyday-word name as the team when the model named it", () => {
    expect(tagTake({ players: [], teams: ["Miami Heat"] }, lex).teams).toEqual(["14"]);
    expect(tagTake({ players: [], teams: ["Heat"] }, lex).teams).toEqual(["14"]);
  });

  it("matches a player's name to him alone", () => {
    expect(tagTake({ players: ["LeBron James"], teams: [] }, lex)).toEqual({
      players: ["1966"],
      teams: [],
    });
  });

  it("leaves out names it doesn't know (a reporter, a rapper)", () => {
    expect(tagTake({ players: ["Tim MacMahon", "2 Chainz"], teams: [] }, lex)).toEqual({
      players: [],
      teams: [],
    });
  });

  it("gives the episode every take's ids and the players' teams", () => {
    const tags = episodeTags(
      [
        { players: ["3136195"], teams: [] },
        { players: ["3136195", "1966"], teams: ["14"] },
      ],
      teamOf,
    );
    expect(tags.players).toEqual(["3136195", "1966"]);
    expect(tags.teams[0]).toBe("14");
    expect(tags.teams).toContain(teamOf("3136195"));
    expect(new Set(tags.teams).size).toBe(tags.teams.length);
  });
});
