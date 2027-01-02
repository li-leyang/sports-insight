import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { combineHighs, mapCareerHighs, mapCareerStats } from "@/lib/espn/mappers";
import { rawAthleteGameLog, rawAthleteStats } from "@/lib/espn/schemas";

const fixture = (name: string) => JSON.parse(readFileSync(`tests/fixtures/espn/${name}.json`, "utf8"));
const stats = (name: string) => rawAthleteStats.parse(fixture(name));

describe("career stats", () => {
  const career = mapCareerStats(stats("athlete-3202-stats"), stats("athlete-3202-stats-playoffs"));

  it("has the regular season and the playoffs", () => {
    expect(career.regular?.averages).toMatchObject({ gamesPlayed: "1233", points: "27.0" });
    expect(career.regular?.totals).toMatchObject({ gamesPlayed: "1233", fieldGoals: "11482-22819" });
    expect(career.playoffs?.averages).toMatchObject({ gamesPlayed: "171", minutes: "40.5" });
  });

  it("sums his regular seasons by franchise, traded seasons and old names included", () => {
    expect(career.byTeam.map((t) => [t.teamId, t.firstSeason, t.lastSeason, t.seasons])).toEqual([
      ["25", 2008, 2016, 9],
      ["9", 2017, 2019, 3],
      ["17", 2021, 2023, 3],
      ["21", 2023, 2025, 3],
      ["10", 2026, 2027, 2],
    ]);
    const okc = career.byTeam[0];
    expect(okc.names).toEqual(["Seattle SuperSonics", "Oklahoma City Thunder"]);
    const games = career.byTeam.reduce((n, t) => n + Number(t.averages.gamesPlayed), 0);
    expect(games).toBe(1233);
    const points = career.byTeam.reduce((n, t) => n + Number(t.totals.points), 0);
    expect(points).toBe(Number(career.regular!.totals.points!.replaceAll(",", "")));
    // Percentages from makes and attempts, not averaged by season.
    const [made, attempted] = okc.totals.fieldGoals!.split("-").map(Number);
    expect(okc.averages.fieldGoalPct).toBe(((100 * made) / attempted).toFixed(1));
  });

  it("has no playoffs for a player who hasn't played in them (ESPN sends his regular season)", () => {
    expect(mapCareerStats(undefined, stats("athlete-5113969-stats-playoffs")).playoffs).toBeUndefined();
  });
});

describe("career highs", () => {
  const raw = rawAthleteGameLog.parse(fixture("athlete-3202-gamelog-2012"));
  const highs = mapCareerHighs([{ seasonYear: 2012, raw }]);

  it("keep the regular season and the playoffs apart", () => {
    expect(highs.regular.find((h) => h.stat === "points")).toMatchObject({ value: 51, times: 1 });
    expect(highs.playoffs.find((h) => h.stat === "points")).toMatchObject({ value: 36 });
    expect(highs.regular.find((h) => h.stat === "points")?.game).toMatchObject({ seasonYear: 2012 });
    expect(highs.regular.map((h) => h.stat)).toContain("threesMade");
  });

  it("combine seasons: the best value, with the latest of the tied games and every one counted", () => {
    const game = (date: string) => ({ ...highs.regular[0].game, date });
    const part = (value: number, date: string, times = 1) => ({
      regular: [{ stat: "points" as const, value, times, game: game(date) }],
      playoffs: [],
    });
    const combined = combineHighs([part(50, "2014-01-17"), part(54, "2014-01-18", 1), part(54, "2020-02-02", 2)]);
    expect(combined.regular).toEqual([{ stat: "points", value: 54, times: 3, game: game("2020-02-02") }]);
    expect(combined.playoffs).toEqual([]);
  });
});
