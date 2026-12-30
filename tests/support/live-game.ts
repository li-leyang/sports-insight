import type { LiveGame, LivePlay, LivePlayerLine } from "@/lib/nba/types";

/** A player's line for the post-game tests: zeros, but for what is given. */
function line(id: string, name: string, over: Partial<LivePlayerLine> = {}): LivePlayerLine {
  return {
    id,
    name,
    starter: true,
    min: 30,
    pm: 0,
    pts: 0,
    fgm: 0,
    fga: 0,
    tpm: 0,
    tpa: 0,
    ftm: 0,
    fta: 0,
    oreb: 0,
    dreb: 0,
    reb: 0,
    ast: 0,
    stl: 0,
    blk: 0,
    tov: 0,
    pf: 0,
    ...over,
  };
}

/**
 * A game for the post-game tests, built from its scoring: each basket is [period, clock, team ("H" or "A"),
 * points, shooter id], and the score runs on from them.
 */
export function liveGame(
  baskets: [number, string, "H" | "A", number, string][],
  over: Partial<LiveGame> = {},
  extra: LivePlay[] = [],
): LiveGame {
  let home = 0;
  let away = 0;
  const plays: LivePlay[] = baskets.map(([period, clock, side, points, shooter]) => {
    if (side === "H") home += points;
    else away += points;
    return {
      period,
      clock,
      homeScore: home,
      awayScore: away,
      teamId: side === "H" ? "21" : "9",
      type: points === 3 ? "Jump Shot" : "Layup Shot",
      text: `${shooter} makes a ${points}`,
      scoring: true,
      points,
      playerIds: [shooter],
    };
  });
  const last = plays.at(-1);
  return {
    id: "401",
    state: "in",
    statusDetail: "",
    period: last?.period ?? 1,
    clock: last?.clock ?? "12:00",
    betweenPeriods: false,
    home: {
      teamId: "21",
      abbreviation: "PHX",
      name: "Phoenix Suns",
      home: true,
      score: home,
      periods: [],
      players: [line("b", "Devin Booker", { pts: 32 }), line("m", "Dejounte Murray", { pts: 23 })],
    },
    away: {
      teamId: "9",
      abbreviation: "GS",
      name: "Golden State Warriors",
      home: false,
      score: away,
      periods: [],
      players: [line("w", "Brandon Williams", { pts: 34 })],
    },
    plays: [...plays, ...extra],
    ...over,
  };
}
