import { describe, expect, it } from "vitest";
import { mapLiveGame } from "@/lib/espn/mappers";
import { rawLiveSummary } from "@/lib/espn/schemas";

const KEYS = [
  "minutes",
  "points",
  "fieldGoalsMade-fieldGoalsAttempted",
  "threePointFieldGoalsMade-threePointFieldGoalsAttempted",
  "freeThrowsMade-freeThrowsAttempted",
  "rebounds",
  "assists",
  "turnovers",
  "steals",
  "blocks",
  "offensiveRebounds",
  "defensiveRebounds",
  "fouls",
  "plusMinus",
];

/** ESPN's `/summary` for a game on, trimmed to what the post-game tools read. */
function summary(status: object, over: { winner?: boolean } = {}) {
  return {
    header: {
      competitions: [
        {
          status,
          competitors: [
            {
              id: "21",
              homeAway: "home",
              score: "98",
              ...over,
              linescores: [{ displayValue: "21" }, { displayValue: "39" }],
              team: { abbreviation: "PHX", displayName: "Phoenix Suns" },
            },
            {
              id: "9",
              homeAway: "away",
              score: "95",
              linescores: [{ displayValue: "26" }],
              team: { abbreviation: "GS", displayName: "Golden State Warriors" },
            },
          ],
        },
      ],
    },
    boxscore: {
      players: [
        {
          team: { id: "21" },
          statistics: [
            {
              keys: KEYS,
              athletes: [
                {
                  athlete: {
                    id: "3136193",
                    displayName: "Devin Booker",
                    jersey: "1",
                    headshot: { href: "https://a.espncdn.com/b.png" },
                    position: { abbreviation: "G" },
                  },
                  starter: true,
                  stats: ["39", "32", "12-19", "5-10", "3-4", "1", "4", "1", "1", "0", "0", "1", "2", "-2"],
                },
                { athlete: { id: "1", displayName: "Bench Guy" }, didNotPlay: true, stats: [] },
              ],
            },
          ],
        },
      ],
    },
    plays: [
      {
        type: { text: "Jump  Shot" },
        text: "Devin Booker makes 26-foot three point jumper",
        awayScore: 95,
        homeScore: 98,
        period: { number: 4 },
        clock: { displayValue: "3:02" },
        scoringPlay: true,
        scoreValue: 3,
        team: { id: "21" },
        participants: [{ athlete: { id: "3136193" } }],
      },
    ],
  };
}

describe("ESPN's live game", () => {
  it("maps status, score by period, player lines with headshots and the plays", () => {
    const raw = rawLiveSummary.parse(
      summary({
        displayClock: "3:02",
        period: 4,
        type: { name: "STATUS_IN_PROGRESS", state: "in", detail: "3:02 - 4th Quarter" },
      }),
    );
    const game = mapLiveGame("401", raw)!;
    expect(game).toMatchObject({ state: "in", period: 4, clock: "3:02", betweenPeriods: false });
    expect(game.home).toMatchObject({ teamId: "21", abbreviation: "PHX", score: 98, periods: [21, 39] });
    expect(game.home.winner).toBeUndefined();
    expect(game.home.players).toHaveLength(1);
    expect(game.home.players[0]).toMatchObject({
      id: "3136193",
      headshot: "https://a.espncdn.com/b.png",
      pts: 32,
      fgm: 12,
      fga: 19,
      tpm: 5,
      pm: -2,
      min: 39,
    });
    expect(game.plays[0]).toMatchObject({ type: "Jump Shot", points: 3, playerIds: ["3136193"], teamId: "21" });
  });

  it("knows the end of a period and the final", () => {
    const end = mapLiveGame(
      "401",
      rawLiveSummary.parse(
        summary({
          displayClock: "0.0",
          period: 3,
          type: { name: "STATUS_END_PERIOD", state: "in", detail: "End of 3rd Quarter" },
        }),
      ),
    )!;
    expect(end.betweenPeriods).toBe(true);
    const final = mapLiveGame(
      "401",
      rawLiveSummary.parse(
        summary({ type: { name: "STATUS_FINAL", state: "post", completed: true, detail: "Final" } }, { winner: true }),
      ),
    )!;
    // A finished game's header has no period: the line score has how many were played.
    expect(final).toMatchObject({ state: "post", period: 2, betweenPeriods: false });
    expect(final.home.winner).toBe(true);
  });

  it("has no clock before tip-off", () => {
    const pre = mapLiveGame("401", rawLiveSummary.parse(summary({ type: { state: "pre", detail: "Tue 10:00 PM" } })))!;
    expect(pre).toMatchObject({ state: "pre", period: undefined, clock: undefined });
  });
});
