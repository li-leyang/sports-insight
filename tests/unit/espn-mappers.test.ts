import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  mapGameFromSummary,
  mapGameLog,
  mapHeadCoach,
  mapPlayerDetail,
  mapRoster,
  mapSchedule,
  mapSeasonDates,
  mapSeasons,
  mapSeasonTotals,
  mapSplits,
  mapStandings,
  mapTeamDetail,
  mapTeams,
  venueName,
} from "@/lib/espn/mappers";
import {
  rawAthleteGameLog,
  rawAthleteOverview,
  rawAthleteResponse,
  rawAthleteSplits,
  rawAthleteStats,
  rawGameTeams,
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

  it("maps the head coach from the roster", () => {
    expect(mapHeadCoach(rawRosterResponse.parse(fixture("roster-13.json")))).toEqual({
      id: "3024",
      name: "JJ Redick",
      experience: 2,
    });
    expect(mapHeadCoach(rawRosterResponse.parse({ athletes: [] }))).toBeUndefined();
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

  it("maps player bio, season and career stats and news", () => {
    const roster = mapRoster(rawRosterResponse.parse(fixture("roster-13.json")), "13");
    const player = mapPlayerDetail({
      bio: rawAthleteResponse.parse(fixture("athlete-1966.json")),
      overview: rawAthleteOverview.parse(fixture("athlete-1966-overview.json")),
      rosterEntry: roster[0],
    });
    expect(player.name).toBe("LeBron James");
    expect(player.id).toBe("1966");
    expect(player.draft).toEqual({ kind: "pick", year: 2003, round: 1, pick: 1, team: "CLE" });
    expect(player.birthDate).toBe("1984-12-30");
    expect(player.season?.points).toBe("17.8");
    expect(player.career?.gamesPlayed).toBe("1645");
    expect(player.news[0].headline).toBeTruthy();
    expect(player.awards.find((a) => a.name === "MVP")?.seasons).toEqual([2009, 2010, 2012, 2013]);
    // Without the optional endpoints the page still gets a valid, emptier player.
    expect(player).toMatchObject({ recentGames: [], seasons: [], splits: [] });
  });

  it("maps this season's game log newest first with shooting lines, skipping preseason", () => {
    const games = mapGameLog(rawAthleteGameLog.parse(fixture("athlete-3945274-gamelog.json")));
    expect(games).toHaveLength(4);
    expect(games.map((g) => g.date)).toEqual([...games.map((g) => g.date)].sort().reverse());
    expect(games[0].stats.fieldGoals).toMatch(/^\d+-\d+$/);
    expect(games[0].stats.threePointers).toMatch(/^\d+-\d+$/);
    expect(games[0].stats.points).toBeDefined();
  });

  it("maps season-by-season rows, with each team and a total for a traded season", () => {
    const seasons = mapSeasons(rawAthleteStats.parse(fixture("athlete-3945274-stats.json")));
    const traded = seasons.filter((s) => s.season === "2024-25");
    expect(traded.map((s) => s.team?.abbreviation)).toEqual(["DAL", "LAL", undefined]);
    expect(traded[2].stats.gamesPlayed).toBe("50");
    expect(seasons.at(-1)?.stats).toMatchObject({
      fieldGoals: expect.stringMatching(/-/),
      threePointPct: expect.any(String),
    });
  });

  it("merges season extras into the summary when the seasons match", () => {
    const player = mapPlayerDetail({
      bio: rawAthleteResponse.parse(fixture("athlete-1966.json")),
      overview: rawAthleteOverview.parse(fixture("athlete-1966-overview.json")),
      stats: rawAthleteStats.parse(fixture("athlete-1966-stats.json")),
    });
    expect(player.season).toMatchObject({
      points: "17.8",
      gamesStarted: expect.any(String),
      doubleDoubles: expect.any(String),
      offensiveRebounds: expect.any(String),
    });
  });

  it("maps splits by venue, result, month and opponent", () => {
    const teams = mapTeams(rawTeamsResponse.parse(fixture("teams.json")));
    const splits = mapSplits(rawAthleteSplits.parse(fixture("athlete-3945274-splits.json")), teams);
    expect(splits.filter((s) => s.group === "venue").map((s) => s.key)).toEqual(["home", "road"]);
    expect(splits.filter((s) => s.group === "result").map((s) => s.key)).toEqual(["wins", "losses"]);
    expect(splits.some((s) => s.group === "month" && s.key === "november")).toBe(true);
    const opponents = splits.filter((s) => s.group === "opponent");
    expect(opponents.length).toBeGreaterThan(3);
    expect(opponents.every((s) => teams.some((t) => t.id === s.key))).toBe(true);
    expect(splits.find((s) => s.key === "home")?.stats.freeThrows).toMatch(/-/);
  });

  it("flags neutral-site games and keeps game notes", () => {
    const games = mapSchedule(rawScheduleResponse.parse(fixture("schedule-24.json")));
    const paris = games.find((g) => g.venue?.city === "Paris");
    expect(paris).toMatchObject({ neutralSite: true, note: "NBA Paris Game" });
    expect(games.find((g) => g.note === "NBA Cup Championship")?.neutralSite).toBe(true);
    expect(games.find((g) => g.note === "NBA Cup - Group Play")?.neutralSite).toBe(false);
    expect(games.filter((g) => !g.neutralSite && !g.note)).toHaveLength(1);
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

describe("venue names", () => {
  it("capitalizes the brand ESPN sends in lowercase", () => {
    expect(venueName("crypto.com Arena")).toBe("Crypto.com Arena");
    expect(venueName("intuit Dome")).toBe("Intuit Dome");
  });

  it("leaves names that are already written right alone", () => {
    for (const name of ["Chase Center", "Madison Square Garden", "Palace of Auburn Hills", "iPhone Arena", "TD Garden"])
      expect(venueName(name)).toBe(name);
  });
});

describe("a game from its summary", () => {
  const summary = JSON.parse(
    readFileSync(join(__dirname, "../fixtures/espn/summary-401910169.json"), "utf8"),
  ) as unknown;

  it("reads who, when and the final score, for games no schedule has", () => {
    const game = mapGameFromSummary("401910169", rawGameTeams.parse(summary));
    expect(game).toMatchObject({
      id: "401910169",
      state: "post",
      name: "Toronto Raptors at Washington Wizards",
      away: { team: { id: "28", abbreviation: "TOR" }, winner: expect.any(Boolean) },
      home: { team: { id: "27", abbreviation: "WSH" } },
      broadcasts: [],
    });
    expect(game?.date).toMatch(/^2026-12-2\dT/);
    expect(game?.home.score).toBeGreaterThan(50);
    expect(game?.away.score).toBeGreaterThan(50);
  });

  it("gives null, not an error, when the header lacks the time or the teams", () => {
    const bare = { header: { competitions: [{ competitors: [{ id: "1", homeAway: "home" }] }] } };
    expect(mapGameFromSummary("1", rawGameTeams.parse(bare))).toBeNull();
  });
});

describe("game logs for milestones", () => {
  const event = (id: string, note?: string, abbreviation?: string) => ({
    id,
    atVs: "vs",
    gameDate: `2025-02-${id.slice(-2)}T01:00:00.000+00:00`,
    ...(note && { eventNote: note }),
    opponent: { id: "2", displayName: "Boston Celtics", ...(abbreviation && { abbreviation }) },
  });
  const raw = rawAthleteGameLog.parse({
    names: ["points"],
    events: {
      "1": event("1", undefined, "BOS"),
      "2": event("2", "NBA All-Star - Semifinals First team to 40 points wins - Untimed"),
      "3": event("3", "NBA Cup Championship", "BOS"),
    },
    seasonTypes: [
      { displayName: "2024-25 Play In Regular Season", categories: [{ events: [] }] },
      {
        displayName: "2024-25 Regular Season",
        categories: [{ events: ["1", "2", "3"].map((eventId) => ({ eventId, stats: ["20"] })) }],
      },
    ],
  });

  it("leaves out All-Star games, keeps the Cup final with its note, and names an opponent without a code", () => {
    const games = mapGameLog(raw, /^(?!.*play.?in).*regular season/i);
    expect(games.map((g) => [g.gameId, g.note])).toEqual([
      ["3", "NBA Cup Championship"],
      ["1", undefined],
    ]);
  });

  it("reads each season's totals with its games played", () => {
    const seasons = mapSeasonTotals(
      rawAthleteStats.parse({
        categories: [
          {
            name: "averages",
            names: ["gamesPlayed", "avgPoints"],
            statistics: [{ season: { year: 2025, displayName: "2024-25" }, stats: ["67", "30.4"] }],
          },
          {
            name: "totals",
            names: ["points"],
            statistics: [{ season: { year: 2025, displayName: "2024-25" }, stats: ["2,036"] }],
          },
        ],
      }),
    );
    expect(seasons).toEqual([{ seasonYear: 2025, stats: { points: "2,036", gamesPlayed: "67" } }]);
  });
});
