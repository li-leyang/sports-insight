import { describe, expect, it } from "vitest";
import { isMarriottHotel, isUnitedFlight } from "@/features/profile/loyalty";
import { rankTeams, TEAM_METRICS } from "@/features/rankings/metrics";
import { mapLeaders, mapTeamStatTable } from "@/lib/espn/mappers";
import { rawStatsByAthlete, rawStatsByTeam } from "@/lib/espn/schemas";
import byAthlete from "../fixtures/espn/stats-by-athlete.json";
import byTeam from "../fixtures/espn/stats-by-team.json";

describe("team rankings", () => {
  const rows = mapTeamStatTable(rawStatsByTeam.parse(byTeam));

  it("reads every metric for all 30 teams", () => {
    expect(rows).toHaveLength(30);
    for (const metric of TEAM_METRICS) {
      expect(
        rows.every((r) => metric.value(r.values) !== undefined),
        metric.key,
      ).toBe(true);
    }
  });

  it("ranks high-is-better and low-is-better metrics the right way, sharing ties", () => {
    const byPoints = rankTeams(rows, "ppg");
    const points = byPoints.map((r) => r.cells.ppg!.value);
    expect(points).toEqual([...points].sort((a, b) => b - a));
    expect(byPoints[0].cells.ppg!.rank).toBe(1);

    const byAllowed = rankTeams(rows, "oppPpg");
    const allowed = byAllowed.map((r) => r.cells.oppPpg!.value);
    expect(allowed).toEqual([...allowed].sort((a, b) => a - b));

    const ranks = byPoints.map((r) => r.cells.ppg!.rank);
    ranks.forEach((rank, i) => {
      if (i > 0 && Math.round(points[i] * 10) === Math.round(points[i - 1] * 10)) expect(rank).toBe(ranks[i - 1]);
    });
  });
});

describe("player leaderboards", () => {
  it("maps ESPN's sorted list with values and teams", () => {
    const leaders = mapLeaders(rawStatsByAthlete.parse(byAthlete), "offensive.avgPoints");
    expect(leaders[0]).toMatchObject({ rank: 1, player: { name: "Luka Doncic" }, team: { abbreviation: "LAL" } });
    expect(leaders[0].displayValue).toBe("36.0");
    expect(mapLeaders(rawStatsByAthlete.parse(byAthlete), "offensive.notAStat")).toEqual([]);
  });
});

describe("loyalty matching", () => {
  it("spots United flights and Marriott-brand hotels", () => {
    expect(isUnitedFlight({ airline: "United Airlines" })).toBe(true);
    expect(isUnitedFlight({ flightNumber: "UA 1234" })).toBe(true);
    expect(isUnitedFlight({ airline: "Delta", flightNumber: "DL 88" })).toBe(false);
    expect(isMarriottHotel({ name: "The Westin Boston Seaport" })).toBe(true);
    expect(isMarriottHotel({ name: "Courtyard Oklahoma City Downtown" })).toBe(true);
    expect(isMarriottHotel({ name: "Hilton Garden Inn" })).toBe(false);
  });
});
