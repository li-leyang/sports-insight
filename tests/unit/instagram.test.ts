import { describe, expect, it } from "vitest";
import instagramData from "../../data/instagram.json";
import { playerInstagram, teamInstagram } from "@/lib/instagram";

const { teams, players } = instagramData.accounts;
const HANDLE = /^[A-Za-z0-9._]{1,30}$/;

describe("Instagram data", () => {
  it("has an account for all 30 teams, and only well-formed usernames", () => {
    expect(Object.keys(teams)).toHaveLength(30);
    for (const handle of [...Object.values(teams), ...Object.values(players)]) expect(handle).toMatch(HANDLE);
  });

  it("covers a good share of players", () => {
    expect(Object.keys(players).length).toBeGreaterThan(300);
  });
});

describe("instagram lookups", () => {
  it("finds a team's or player's account by ESPN id", () => {
    expect(teamInstagram("13")).toBe("lakers");
    expect(teamInstagram("9")).toBe("warriors");
    expect(playerInstagram("3975")).toBe("stephencurry30");
  });

  it("knows nothing about an unknown id", () => {
    expect(teamInstagram("999")).toBeUndefined();
    expect(playerInstagram("0")).toBeUndefined();
  });
});
