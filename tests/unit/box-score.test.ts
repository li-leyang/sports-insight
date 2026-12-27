import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mapBoxScore } from "@/lib/espn/mappers";
import { rawGameSummary } from "@/lib/espn/schemas";
import { gamesByTeam, teamStats } from "@/features/stats/model";

const fixture = (name: string) =>
  JSON.parse(readFileSync(join(__dirname, "../fixtures/espn", name), "utf8")) as unknown;

// Raptors at Wizards, December 22, 2026.
const game = mapBoxScore("401910169", rawGameSummary.parse(fixture("summary-401910169.json")));

describe("box scores from ESPN", () => {
  it("reads both teams' lines and everyone who played", () => {
    expect(game).toBeDefined();
    const [a, b] = game!.teams;
    expect([a.abbreviation, b.abbreviation].sort()).toEqual(["TOR", "WSH"]);
    for (const team of game!.teams) {
      // The players' points add up to the team's, and nobody listed sat out.
      expect(team.players.reduce((n, p) => n + p.pts, 0)).toBe(team.pts);
      expect(team.players.every((p) => p.min > 0 || p.fga > 0)).toBe(true);
    }
  });

  it("reads paint and fast break points, and points off the other side's turnovers", () => {
    const byTeam = Object.fromEntries(game!.teams.map((t) => [t.abbreviation, t]));
    expect(byTeam.TOR).toMatchObject({ paintPts: 38, fastBreakPts: 15 });
    expect(byTeam.WSH).toMatchObject({ paintPts: 56, fastBreakPts: 14 });
    // ESPN lists what each side conceded off its own turnovers: Washington gave up 24, Toronto 16.
    expect(byTeam.TOR.ptsOffTov).toBe(24);
    expect(byTeam.WSH.ptsOffTov).toBe(16);
  });

  it("averages the new numbers over the games that have them", () => {
    const old = structuredClone(game!);
    old.gameId = "1";
    old.date = "2026-12-01T00:00:00Z";
    for (const team of old.teams) {
      delete team.paintPts;
      delete team.fastBreakPts;
      delete team.ptsOffTov;
    }
    const raptors = teamStats(gamesByTeam([game!, old]).get(game!.teams.find((t) => t.abbreviation === "TOR")!.id)!);
    expect(raptors).toMatchObject({ games: 2, paintPts: 38, oppPaintPts: 56, ptsOffTov: 24, oppPtsOffTov: 16 });
    expect(teamStats(gamesByTeam([old]).get(old.teams[0].id)!)?.paintPts).toBeUndefined();
  });
});
