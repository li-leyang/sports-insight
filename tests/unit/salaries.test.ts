import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  currentSalaries,
  currentSeasonEnd,
  rankSeason,
  salaryHistory,
  type SalaryEntry,
  salarySeasons,
  SEASONS,
} from "@/features/salaries/model";

const entry = (id: string, team: string | undefined, salary: number, extra: Partial<SalaryEntry> = {}) => ({
  id,
  name: `P${id}`,
  team,
  salary,
  ...extra,
});

describe("salary seasons", () => {
  it("are the season under way (from July, the next one) and the four before", () => {
    expect(currentSeasonEnd("2026-12-27")).toBe(2027);
    expect(currentSeasonEnd("2027-06-30")).toBe(2027);
    expect(currentSeasonEnd("2027-07-01")).toBe(2028);
    expect(salarySeasons("2026-12-27")).toEqual([2027, 2026, 2025, 2024, 2023]);
  });
});

describe("salary rankings", () => {
  const season = rankSeason(2026, [
    entry("1", "9", 50),
    entry("2", "9", 30),
    entry("3", "13", 50),
    entry("4", "13", 10),
    entry("5", undefined, 40, { club: "London Lions" }),
    entry("6", "2", 0),
  ]);

  it("rank players by salary, ties sharing a rank", () => {
    expect(season.players.map((p) => [p.id, p.rank])).toEqual([
      ["1", 1],
      ["3", 1],
      ["5", 3],
      ["2", 4],
      ["4", 5],
    ]);
  });

  it("add up each team's players, leaving out players abroad, with its highest paid", () => {
    expect(season.teams.map((t) => [t.team, t.payroll, t.players, t.top.id, t.rank])).toEqual([
      ["9", 80, 2, "1", 1],
      ["13", 60, 2, "3", 2],
    ]);
  });
});

describe("the current season", () => {
  const listed = [entry("1", "9", 50), entry("2", "9", 30), entry("3", "13", 20, { club: undefined })];
  const rostered = [
    // Traded since the list: now on the Lakers, with a roster contract a little different from the list.
    { id: "1", name: "P1", teamId: "13", contract: { salary: 52, seasonYear: 2027 } },
    // A roster contract from another season doesn't count.
    { id: "3", name: "P3", teamId: "13", contract: { salary: 99, seasonYear: 2026 } },
    // Signed since the list.
    { id: "7", name: "P7", teamId: "2", contract: { salary: 5, seasonYear: 2027 } },
    // A two-way contract has no salary on ESPN.
    { id: "8", name: "P8", teamId: "2", contract: { salary: 0, seasonYear: 2027 } },
  ];

  it("puts players on today's team, takes a roster's contract, and adds new signings", () => {
    expect(currentSalaries(2027, listed, rostered).map((e) => [e.id, e.team, e.salary])).toEqual([
      ["1", "13", 52],
      // On no roster now (waived): ranked among players, in no team's payroll.
      ["2", undefined, 30],
      ["3", "13", 20],
      ["7", "2", 5],
    ]);
  });
});

describe("saved salary lists", () => {
  const files = readdirSync("data/salaries").filter((f) => f.endsWith(".json"));
  const seasons = files.map((f) => ({
    end: Number(f.replace(".json", "")),
    ...(JSON.parse(readFileSync(`data/salaries/${f}`, "utf8")) as { season: string; players: SalaryEntry[] }),
  }));

  it("cover the five seasons, one after another", () => {
    const ends = seasons.map((s) => s.end).sort();
    expect(ends).toHaveLength(SEASONS);
    expect(ends.every((end, i) => i === 0 || end === ends[i - 1] + 1)).toBe(true);
  });

  it("list each player once, every team, highest paid first", () => {
    for (const s of seasons) {
      expect(s.season, String(s.end)).toBe(`${s.end - 1}-${String(s.end).slice(2)}`);
      expect(new Set(s.players.map((p) => p.id)).size, String(s.end)).toBe(s.players.length);
      expect(s.players.length, String(s.end)).toBeGreaterThan(400);
      expect(new Set(s.players.map((p) => p.team).filter(Boolean)).size, String(s.end)).toBe(30);
      expect(
        s.players.every((p, i) => p.salary > 0 && (i === 0 || s.players[i - 1].salary >= p.salary)),
        String(s.end),
      ).toBe(true);
      // Every player is on an NBA team or a club abroad.
      expect(
        s.players.filter((p) => !p.team && !p.club),
        String(s.end),
      ).toEqual([]);
    }
  });
});

describe("a player's salary by season", () => {
  it("takes the covered seasons from the rankings and older ones from his contract, leaving out $0 years", () => {
    const covered = [2027, 2026, 2025, 2024, 2023];
    const ranked = [
      { end: 2027, salary: 20, rank: 96 },
      { end: 2025, salary: 30, rank: 54 },
    ];
    const contract = [
      { seasonYear: 2027, salary: 99 }, // the rankings win in the seasons they cover
      { seasonYear: 2026, salary: 0 }, // not ranked that season: left out, like the Salaries page
      { seasonYear: 2022, salary: 10 },
      { seasonYear: 2021, salary: 0 }, // a two-way year
    ];
    expect(salaryHistory(covered, ranked, contract)).toEqual([
      { seasonYear: 2027, salary: 20, rank: 96 },
      { seasonYear: 2025, salary: 30, rank: 54 },
      { seasonYear: 2022, salary: 10 },
    ]);
  });
});
