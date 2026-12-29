import { describe, expect, it } from "vitest";
import accountData from "../../data/social-accounts.json";
import { accountFile, playerAccounts, teamAccounts } from "@/lib/social-accounts";

const { instagram, x, weibo } = accountFile.parse(accountData).accounts;
const HANDLES = { instagram: /^[A-Za-z0-9._]{1,30}$/, x: /^[A-Za-z0-9_]{1,15}$/ };

describe("social account data", () => {
  it("has an Instagram and an X account for all 30 teams, and only well-formed usernames", () => {
    for (const [key, accounts] of Object.entries({ instagram, x })) {
      expect(Object.keys(accounts.teams), key).toHaveLength(30);
      for (const handle of [...Object.values(accounts.teams), ...Object.values(accounts.players)]) {
        expect(handle, key).toMatch(HANDLES[key as keyof typeof HANDLES]);
      }
    }
  });

  it("covers a good share of players", () => {
    expect(Object.keys(instagram.players).length).toBeGreaterThan(300);
    expect(Object.keys(x.players).length).toBeGreaterThan(500);
    // Weibo is thin: only the teams whose NBA.com page links one, and the few players on Wikidata.
    expect(Object.keys(weibo.teams).length).toBeGreaterThanOrEqual(5);
    expect(Object.keys(weibo.players).length).toBeGreaterThanOrEqual(5);
  });
});

describe("account lookups", () => {
  it("finds a team's or player's accounts by ESPN id", () => {
    expect(teamAccounts("13")).toEqual({ instagram: "lakers", x: "Lakers", weibo: "la_lakers" });
    expect(teamAccounts("9")).toEqual({ instagram: "warriors", x: "warriors", weibo: undefined }); // not the WarriorsPR side account
    expect(playerAccounts("3975")).toEqual({ instagram: "stephencurry30", x: "StephenCurry30" });
  });

  it("returns each network separately, so a player can have one without the other", () => {
    const onlyOne = Object.keys(x.players).find((id) => !instagram.players[id])!;
    expect(playerAccounts(onlyOne).instagram).toBeUndefined();
    expect(playerAccounts(onlyOne).x).toBeTruthy();
  });

  it("knows nothing about an unknown id", () => {
    expect(teamAccounts("999")).toEqual({});
    expect(playerAccounts("0")).toEqual({});
  });
});
