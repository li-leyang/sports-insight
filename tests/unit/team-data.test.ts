import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as OpenCC from "opencc-js";
import { describe, expect, it } from "vitest";
import names from "../../data/players-zh.json";
import { playoffHistory } from "@/features/teams/history";
import { mapTeamRanks } from "@/lib/espn/mappers";
import { rawDivisionStandingsResponse } from "@/lib/espn/schemas";

const fixture = (name: string): unknown => JSON.parse(readFileSync(join(__dirname, "../fixtures/espn", name), "utf8"));

describe("team ranks", () => {
  it("gives every team a conference seed and a 1-5 division rank", () => {
    const ranks = mapTeamRanks(rawDivisionStandingsResponse.parse(fixture("standings-divisions.json")));
    expect(Object.keys(ranks)).toHaveLength(30);
    for (const conference of ["east", "west"] as const) {
      const seeds = Object.values(ranks)
        .filter((r) => r.conference === conference)
        .map((r) => r.conferenceRank)
        .sort((a, b) => a - b);
      expect(seeds).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    }
    const divisions = Object.groupBy(Object.values(ranks), (r) => r.division);
    expect(Object.keys(divisions)).toHaveLength(6);
    for (const teams of Object.values(divisions)) {
      expect(teams!.map((r) => r.divisionRank).sort()).toEqual([1, 2, 3, 4, 5]);
      // Division order follows conference seeding.
      const bySeed = [...teams!].sort((a, b) => a.conferenceRank - b.conferenceRank);
      expect(bySeed.map((r) => r.divisionRank)).toEqual([1, 2, 3, 4, 5]);
    }
  });
});

describe("playoff history data", () => {
  it.each([
    ["2", "Celtics", 18],
    ["13", "Lakers", 17],
    ["9", "Warriors", 7],
    ["4", "Bulls", 6],
    ["24", "Spurs", 5],
    ["25", "Thunder", 2],
    ["12", "Clippers", 0],
  ])("team %s (%s) has %i titles", (id, _, titles) => {
    expect(playoffHistory(id).titles).toBe(titles);
  });

  it("groups seasons by furthest round, newest first, without repeats", () => {
    const celtics = playoffHistory("2");
    expect(celtics.stages[0].stage).toBe("champion");
    expect(celtics.stages[0].seasons[0].season).toBe(2024);
    const all = celtics.stages.flatMap((s) => s.seasons.map((x) => x.season));
    expect(new Set(all).size).toBe(all.length);
    expect(celtics.playoffAppearances).toBe(all.length);
    expect(celtics.conferenceTitles).toBe(
      celtics.titles + (celtics.stages[1].stage === "finals" ? celtics.stages[1].seasons.length : 0),
    );
  });

  it("keeps a franchise's history across relocation and conference changes", () => {
    const thunder = playoffHistory("25");
    expect(thunder.stages[0].seasons.map((s) => s.season)).toEqual([2025, 1979]);
    const bucks = playoffHistory("15").stages[0].seasons;
    expect(bucks).toEqual([
      { season: 2021, stage: "champion", conference: "east" },
      { season: 1971, stage: "champion", conference: "west" },
    ]);
  });
});

describe("Chinese player names", () => {
  it("covers players with Simplified names and a known source", () => {
    const players = Object.values(names.players);
    const toSimplified = OpenCC.Converter({ from: "t", to: "cn" });
    expect(players.length).toBeGreaterThan(400);
    for (const p of players) {
      expect(["wiki", "wikidata", "ai", "override"]).toContain(p.source);
      expect(p.zh).toMatch(/^[一-鿿A-Z·\-]+$/);
      expect(toSimplified(p.zh), `${p.en} should be in Simplified Chinese`).toBe(p.zh);
    }
    expect(names.players["3032977"]?.zh).toBe("扬尼斯·阿德托昆博");
    expect(names.players["3975"]?.zh).toBe("斯蒂芬·库里");
  });
});
