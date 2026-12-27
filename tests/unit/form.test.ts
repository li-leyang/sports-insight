import { describe, expect, it } from "vitest";
import { recentForm } from "@/features/games/form";
import type { Game } from "@/lib/nba/types";

/** A finished game for team "1": "W" or "L", newest first. */
const game = (result: "W" | "L", i: number, home = i % 2 === 0): Game => {
  const us = { team: { id: "1", abbreviation: "US", name: "Us", shortName: "Us", logo: "" }, winner: result === "W" };
  const them = {
    team: { id: "2", abbreviation: "TH", name: "Them", shortName: "Them", logo: "" },
    winner: result === "L",
  };
  return {
    id: String(i),
    date: `2026-12-${String(30 - i).padStart(2, "0")}T00:00:00Z`,
    name: "",
    state: "post",
    statusDetail: "Final",
    home: home ? us : them,
    away: home ? them : us,
    neutralSite: false,
    broadcasts: [],
  };
};
const games = (results: string) => [...results].map((r, i) => game(r as "W" | "L", i));

describe("recent form", () => {
  it("counts the last 10 games' wins and losses, home or away", () => {
    const form = recentForm(games("WWLWLLWWWLWWWW"), "1");
    expect(form.games).toHaveLength(10);
    expect([form.wins, form.losses]).toEqual([6, 4]);
  });

  it("follows the streak past the last 10 games", () => {
    expect(recentForm(games("WWWWWWWWWWWWL"), "1").streak).toEqual({ won: true, n: 12 });
    expect(recentForm(games("LLW"), "1").streak).toEqual({ won: false, n: 2 });
    expect(recentForm(games("WL"), "1").streak).toEqual({ won: true, n: 1 });
  });

  it("handles a season that hasn't started", () => {
    expect(recentForm([], "1")).toEqual({ games: [], wins: 0, losses: 0, streak: undefined });
  });
});
