import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  mapPlayerDetail,
  mapRoster,
  mapSchedule,
  mapSeasonDates,
  mapStandings,
  mapTeamDetail,
  mapTeams,
} from "@/lib/espn/mappers";
import {
  rawAthleteOverview,
  rawAthleteResponse,
  rawRosterResponse,
  rawScheduleResponse,
  rawScoreboardResponse,
  rawSeasonResponse,
  rawStandingsResponse,
  rawTeamResponse,
  rawTeamsResponse,
} from "@/lib/espn/schemas";

const fixture = (name: string): unknown => JSON.parse(readFileSync(join(__dirname, "../fixtures/espn", name), "utf8"));

describe("ESPN mappers", () => {
  it("maps all 30 teams with logos and colors", () => {
    const teams = mapTeams(rawTeamsResponse.parse(fixture("teams.json")));
    expect(teams).toHaveLength(30);
    const hawks = teams.find((t) => t.abbreviation === "ATL");
    expect(hawks).toMatchObject({ name: "Atlanta Hawks", color: "c8102e" });
    expect(hawks?.logo).toMatch(/^https:\/\/a\.espncdn\.com\/.*\/500\/atl\.png$/);
    expect(hawks?.logoDark).toContain("500-dark");
  });

  it("maps a team's venue and record", () => {
    const team = mapTeamDetail(rawTeamResponse.parse(fixture("team-13.json")));
    expect(team.venue).toMatchObject({ city: "Los Angeles", region: "CA" });
    expect(team.record?.overall.summary).toMatch(/^\d+-\d+$/);
    expect(team.record?.home).toBeDefined();
  });

  it("maps roster contracts, keeping only active current deals", () => {
    const roster = mapRoster(rawRosterResponse.parse(fixture("roster-13.json")), "13");
    const luka = roster.find((p) => p.name === "Luka Doncic");
    expect(luka?.contract).toMatchObject({ salary: 49_500_000, seasonYear: 2027, yearsRemaining: 3 });
    expect(luka?.contract?.history[0].seasonYear).toBe(2027);
    expect(luka?.injuryStatus).toBe("Out");
    const noDeal = roster.find((p) => p.name === "Cameron Carr");
    expect(noDeal?.contract).toBeUndefined();
    expect(noDeal?.college).toBe("Baylor");
  });

  it("maps player bio, season and career stats, game log and news", () => {
    const roster = mapRoster(rawRosterResponse.parse(fixture("roster-13.json")), "13");
    const player = mapPlayerDetail(
      rawAthleteResponse.parse(fixture("athlete-1966.json")),
      rawAthleteOverview.parse(fixture("athlete-1966-overview.json")),
      roster[0],
    );
    expect(player.name).toBe("LeBron James");
    expect(player.id).toBe("1966");
    expect(player.draft).toContain("2003");
    expect(player.birthDate).toBe("1984-12-30");
    expect(player.season?.points).toBe("17.8");
    expect(player.career?.gamesPlayed).toBe("1645");
    expect(player.recentGames.length).toBeGreaterThan(0);
    expect(player.recentGames[0]).toMatchObject({ atVs: "@", result: "W" });
    expect(player.recentGames[0].stats.points).toBeDefined();
    expect(player.news[0].headline).toBeTruthy();
    expect(player.awards.find((a) => a.name === "MVP")?.count).toBe("4x");
  });

  it("maps team schedule games sorted by date with venue and broadcasts", () => {
    const games = mapSchedule(rawScheduleResponse.parse(fixture("schedule-13.json")));
    expect(games.length).toBe(8);
    const dates = games.map((g) => g.date);
    expect([...dates].sort()).toEqual(dates);
    const final = games.find((g) => g.state === "post");
    expect(final?.home.score).toBeTypeOf("number");
    const upcoming = games.find((g) => g.state === "pre");
    expect(upcoming?.venue?.city).toBeTruthy();
    expect(upcoming?.broadcasts.length).toBeGreaterThan(0);
  });

  it("maps scoreboard games, whose scores and logos use a different shape", () => {
    const games = mapSchedule(rawScoreboardResponse.parse(fixture("scoreboard.json")));
    expect(games.length).toBe(3);
    expect(games.every((g) => g.home.team.logo.startsWith("https://"))).toBe(true);
  });

  it("maps standings into two conferences ordered by seed", () => {
    const standings = mapStandings(rawStandingsResponse.parse(fixture("standings.json")));
    expect(standings.conferences.map((c) => c.name)).toEqual(["Eastern Conference", "Western Conference"]);
    const east = standings.conferences[0].rows;
    expect(east).toHaveLength(15);
    expect(east[0].seed).toBe(1);
    expect(east[0].lastTen).toMatch(/^\d+-\d+$/);
  });

  it("maps season phases to Pacific calendar days", () => {
    const dates = mapSeasonDates(rawSeasonResponse.parse(fixture("season-2027.json")));
    expect(dates).toEqual([
      { milestone: "preseasonStart", day: "2026-09-30" },
      { milestone: "regularSeasonStart", day: "2026-10-20" },
      { milestone: "playInStart", day: "2027-04-12" },
      { milestone: "playoffsStart", day: "2027-04-17" },
      { milestone: "seasonEnd", day: "2027-06-25" },
    ]);
  });
});
