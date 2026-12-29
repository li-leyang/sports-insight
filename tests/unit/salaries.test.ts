import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CAP_LINES,
  type CapLevels,
  capPosition,
  type Contract,
  contractTags,
  contractsIn,
  contractTerms,
  contractYears,
  currentSalaries,
  deadMoneyByTeam,
  currentSeasonEnd,
  rankSeason,
  salaryHistory,
  type SalaryEntry,
  salarySeasons,
  searchText,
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
    expect(season.teams.map((t) => [t.team, t.payroll, t.players, t.top?.id, t.rank])).toEqual([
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

describe("the current season's contracts", () => {
  const listed = [entry("1", "9", 50), entry("2", "9", 30), entry("3", "13", 5)];
  const rostered = [
    { id: "1", name: "P1", teamId: "9", experienceYears: 10 },
    // Waived by the Warriors (who still owe him) and signed by the Lakers on a minimum.
    { id: "2", name: "P2", teamId: "13", experienceYears: 12 },
    // On a two-way contract: ESPN lists a salary, but it doesn't count toward the cap.
    { id: "3", name: "P3", teamId: "13", experienceYears: 1 },
    // Not in the contracts: ESPN's roster contract stands.
    { id: "4", name: "P4", teamId: "2", contract: { salary: 7, seasonYear: 2027 } },
  ];
  const contracts: Contract[] = [
    { id: "1", name: "P1", team: "9", salary: 52, future: [{ end: 2028, salary: 55, option: "player" }] },
    { id: "2", name: "P2", team: "9", salary: 28, former: true },
    { id: "2", name: "P2", team: "13", salary: 2 },
    { id: "3", name: "P3", team: "13", salary: 0, twoWay: true },
    // Signed, but not on ESPN's rosters yet.
    {
      id: "5",
      name: "P5",
      team: "2",
      salary: 3,
      rookieScale: true,
      future: [{ end: 2028, salary: 4, option: "team" }],
    },
  ];

  it("pay what the contracts say, on today's team, leaving out two-way contracts", () => {
    const entries = currentSalaries(2027, listed, rostered, contracts);
    expect(entries.map((e) => [e.id, e.team, e.salary])).toEqual([
      ["1", "9", 52],
      ["2", "13", 2],
      ["3", "13", 0],
      ["4", "2", 7],
      ["5", "2", 3],
    ]);
    const season = rankSeason(2027, entries, deadMoneyByTeam(contracts));
    // The Warriors' payroll counts what they owe the player they waived.
    expect(season.teams.map((t) => [t.team, t.payroll, t.deadMoney, t.players])).toEqual([
      ["9", 80, 28, 1],
      ["2", 10, 0, 2],
      ["13", 2, 0, 1],
    ]);
    expect(entries.map((e) => contractTags(e.terms))).toEqual([
      ["playerOption"],
      ["ufa"],
      ["rfa"],
      [],
      ["teamOption", "rookieScale"],
    ]);
  });

  it("make players finishing a rookie scale deal, or three years in, restricted free agents", () => {
    const ending = { name: "P", team: "1", salary: 1 };
    expect(contractTerms({ ...ending, rookieScale: true }, 3).expiring).toBe("rfa");
    expect(contractTerms(ending, 2).expiring).toBe("rfa");
    expect(contractTerms(ending, 3).expiring).toBe("ufa");
    expect(contractTerms(ending).expiring).toBe("ufa");
    // An extension after the rookie scale deal: unrestricted when it ends, years from now.
    const extended = { ...ending, rookieScale: true, extended: true, future: [{ end: 2028, salary: 9 }] };
    expect(contractTerms(extended, 3).freeAgent).toBe("ufa");
    expect(contractTerms(extended, 3).expiring).toBeUndefined();
    // Two years in, on a two-year deal: three years in when it ends, so restricted.
    expect(contractTerms({ ...ending, future: [{ end: 2028, salary: 2 }] }, 1).freeAgent).toBe("rfa");
    const guaranteed = { ...ending, future: [{ end: 2028, salary: 2 }] };
    expect(contractTerms(guaranteed, 5)).toEqual({ later: [{ end: 2028, salary: 2 }], freeAgent: "ufa" });
    const partial = { ...ending, future: [{ end: 2028, salary: 2, guarantee: "partial" as const }] };
    expect(contractTags(contractTerms(partial, 5))).toEqual(["partiallyGuaranteed"]);
  });
});

describe("a contract season by season", () => {
  it("is this season, the later ones with their marks, then the free agency it ends in", () => {
    const terms = contractTerms(
      {
        name: "P",
        team: "1",
        salary: 10,
        rookieScale: true,
        future: [
          { end: 2028, salary: 11, option: "team" },
          { end: 2029, salary: 12, guarantee: "partial" },
        ],
      },
      1,
    );
    expect(contractYears(10, terms, 6)).toEqual([
      { salary: 10 },
      { salary: 11, mark: "teamOption" },
      { salary: 12, mark: "partiallyGuaranteed" },
      { freeAgent: "rfa" },
      undefined,
      undefined,
    ]);
    // Without contract terms (not in the contracts), this season only.
    expect(contractYears(5, undefined, 3)).toEqual([{ salary: 5 }, undefined, undefined]);
  });

  it("is searched without case or accents", () => {
    expect(searchText("Luka Dončić 卢卡·东契奇")).toBe("luka doncic 卢卡·东契奇");
  });
});

describe("a later season's contracts", () => {
  const contracts: Contract[] = [
    {
      id: "1",
      name: "P1",
      team: "9",
      salary: 10,
      rookieScale: true,
      future: [
        { end: 2028, salary: 11, option: "team" },
        { end: 2029, salary: 12 },
      ],
    },
    // A rookie deal with an extension from next season: no longer rookie scale then.
    {
      id: "2",
      name: "P2",
      team: "9",
      salary: 5,
      rookieScale: true,
      extended: true,
      future: [{ end: 2028, salary: 30 }],
    },
    // Ends this season: not in later ones.
    { id: "3", name: "P3", team: "9", salary: 7 },
    // Dead money that runs on.
    { id: "4", name: "P4", team: "13", salary: 2, former: true, future: [{ end: 2028, salary: 2 }] },
  ];

  it("are each contract's salary that season, its mark, and the seasons after", () => {
    const later = contractsIn(contracts, 2028);
    expect(later.map((c) => [c.id, c.salary, c.mark, c.future?.length, c.rookieScale])).toEqual([
      ["1", 11, "teamOption", 1, true],
      ["2", 30, undefined, 0, undefined],
      ["4", 2, undefined, 0, undefined],
    ]);
    const rostered = [
      { id: "1", name: "P1", teamId: "9", experienceYears: 1 },
      { id: "2", name: "P2", teamId: "2", experienceYears: 3 },
    ];
    const season = rankSeason(2028, currentSalaries(2028, [], rostered, later, 1), deadMoneyByTeam(later));
    expect(season.players.map((p) => [p.id, p.team, p.salary, p.mark])).toEqual([
      ["2", "2", 30, undefined],
      ["1", "9", 11, "teamOption"],
    ]);
    expect(season.teams.map((t) => [t.team, t.payroll])).toEqual([
      ["2", 30],
      ["9", 11],
      ["13", 2],
    ]);
    // P1 finishes the rookie deal after 2028-29: restricted. P2 after the extension: unrestricted.
    expect(season.players.map((p) => p.terms?.freeAgent)).toEqual(["ufa", "rfa"]);
  });
});

describe("cap position", () => {
  const levels = { minimum: 100, cap: 110, tax: 130, firstApron: 135, secondApron: 140 };

  it("is the highest line a payroll is over, and how far the next one is", () => {
    expect(capPosition(95, levels)).toEqual({ next: { line: "minimum", by: 5 } });
    expect(capPosition(105, levels)).toEqual({ over: "minimum", next: { line: "cap", by: 5 } });
    expect(capPosition(110, levels)).toEqual({ over: "cap", next: { line: "tax", by: 20 } });
    expect(capPosition(134, levels)).toEqual({ over: "tax", next: { line: "firstApron", by: 1 } });
    expect(capPosition(139, levels)).toEqual({ over: "firstApron", next: { line: "secondApron", by: 1 } });
    expect(capPosition(150, levels)).toEqual({ over: "secondApron" });
  });
});

describe("saved contracts and cap lines", () => {
  const saved = JSON.parse(readFileSync("data/contracts.json", "utf8")) as {
    season: string;
    totals: Record<string, number>;
    players: Contract[];
  };
  const levels = JSON.parse(readFileSync("data/cap-levels.json", "utf8")) as {
    seasons: Record<string, CapLevels>;
  };

  it("add up to each team's total, and match every player to an ESPN id", () => {
    expect(Object.keys(saved.totals)).toHaveLength(30);
    for (const [team, total] of Object.entries(saved.totals)) {
      const sum = saved.players.filter((p) => p.team === team).reduce((s, p) => s + p.salary, 0);
      expect(sum, team).toBe(total);
    }
    expect(saved.players.filter((p) => !p.id)).toEqual([]);
    // One contract a player is paid under now, the rest counted by teams he left.
    const active = saved.players.filter((p) => !p.former).map((p) => p.id);
    expect(new Set(active).size).toBe(active.length);
  });

  it("have the cap lines for the contracts' season, in order", () => {
    const end = Number(saved.season.slice(0, 4)) + 1;
    const lines = levels.seasons[String(end)];
    expect(lines).toBeDefined();
    for (const l of Object.values(levels.seasons))
      expect(CAP_LINES.map((line) => l[line])).toEqual(CAP_LINES.map((line) => l[line]).sort((a, b) => a - b));
  });
});
