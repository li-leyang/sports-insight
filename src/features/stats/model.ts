/**
 * Player and team stats over a window of games (the season, or the last 3/5/7/10/20), from box scores.
 * Advanced stats follow Basketball-Reference's formulas (https://www.basketball-reference.com/about/glossary.html),
 * summed over the window's games: a player's usage, for example, uses their team's totals in the games they played.
 * Pure functions, unit tested in tests/unit/stats-model.test.ts.
 */
import type { BoxLine, BoxPlayer, BoxScore, BoxTeam } from "@/lib/nba/types";

/** The regular season, the playoffs, or every game of the season (both). */
export const SEASON_PARTS = ["regular", "playoffs", "all"] as const;
export type SeasonPart = (typeof SEASON_PARTS)[number];
export const isSeasonPart = (value: unknown): value is SeasonPart => SEASON_PARTS.some((p) => p === value);

export const WINDOWS = ["season", "3", "5", "7", "10", "20"] as const;
export type StatWindow = (typeof WINDOWS)[number];
export const isWindow = (value: unknown): value is StatWindow => WINDOWS.some((w) => w === value);

/** The newest games of a window: all of them for "season". `rows` are newest first. */
export function inWindow<T>(rows: T[], window: StatWindow): T[] {
  return window === "season" ? rows : rows.slice(0, Number(window));
}

/** One team's side of a game, with the opponent's. */
export interface TeamGame {
  game: BoxScore;
  team: BoxTeam;
  opp: BoxTeam;
}

/** One player's game, with their team's and the opponent's lines. */
export interface PlayerGame extends TeamGame {
  player: BoxPlayer;
}

/** Every team's games, newest first, keyed by team id. `games` are newest first. */
export function gamesByTeam(games: BoxScore[]): Map<string, TeamGame[]> {
  const byTeam = new Map<string, TeamGame[]>();
  for (const game of games) {
    const [a, b] = game.teams;
    for (const [team, opp] of [
      [a, b],
      [b, a],
    ] as const) {
      const list = byTeam.get(team.id) ?? [];
      list.push({ game, team, opp });
      byTeam.set(team.id, list);
    }
  }
  return byTeam;
}

/** Every player's games, newest first, keyed by player id. `games` are newest first. */
export function gamesByPlayer(games: BoxScore[]): Map<string, PlayerGame[]> {
  const byPlayer = new Map<string, PlayerGame[]>();
  for (const [, teamGames] of gamesByTeam(games)) {
    for (const g of teamGames) {
      for (const player of g.team.players) {
        const list = byPlayer.get(player.id) ?? [];
        list.push({ ...g, player });
        byPlayer.set(player.id, list);
      }
    }
  }
  for (const list of byPlayer.values()) list.sort((x, y) => y.game.date.localeCompare(x.game.date));
  return byPlayer;
}

const KEYS = [
  "pts",
  "fgm",
  "fga",
  "tpm",
  "tpa",
  "ftm",
  "fta",
  "oreb",
  "dreb",
  "reb",
  "ast",
  "stl",
  "blk",
  "tov",
  "pf",
] as const;

function sum(lines: BoxLine[]): BoxLine {
  const total = Object.fromEntries(KEYS.map((k) => [k, 0])) as unknown as BoxLine;
  for (const line of lines) for (const k of KEYS) total[k] += line[k];
  return total;
}

/** Basketball-Reference's possession estimate for a team against an opponent (averaged with the opponent's). */
export function possessions(t: BoxLine, o: BoxLine): number {
  const one = (a: BoxLine, b: BoxLine) => {
    const orebShare = a.oreb + b.dreb > 0 ? a.oreb / (a.oreb + b.dreb) : 0;
    return a.fga + 0.4 * a.fta - 1.07 * orebShare * (a.fga - a.fgm) + a.tov;
  };
  return 0.5 * (one(t, o) + one(o, t));
}

/** The average of the values given, skipping missing ones (box scores saved before a stat was added). */
function average(values: (number | undefined)[]): number | undefined {
  const known = values.filter((v): v is number => v !== undefined);
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : undefined;
}

const ratio = (a: number, b: number) => (b > 0 ? a / b : undefined);
const pct = (a: number, b: number) => (b > 0 ? (100 * a) / b : undefined);

/** Double-digit counts among points, rebounds, assists, steals and blocks. */
function doubleDigits(p: BoxLine): number {
  return [p.pts, p.reb, p.ast, p.stl, p.blk].filter((v) => v >= 10).length;
}

/** Hollinger's Game Score of one game. */
function gameScore(p: BoxLine): number {
  return (
    p.pts +
    0.4 * p.fgm -
    0.7 * p.fga -
    0.4 * (p.fta - p.ftm) +
    0.7 * p.oreb +
    0.3 * p.dreb +
    p.stl +
    0.7 * p.ast +
    0.7 * p.blk -
    0.4 * p.pf -
    p.tov
  );
}

/** Per-game averages and shooting shared by players and teams. */
function shared(total: BoxLine, games: number) {
  const per = (k: keyof BoxLine) => total[k] / games;
  return {
    pts: per("pts"),
    reb: per("reb"),
    oreb: per("oreb"),
    dreb: per("dreb"),
    ast: per("ast"),
    stl: per("stl"),
    blk: per("blk"),
    tov: per("tov"),
    pf: per("pf"),
    fgm: per("fgm"),
    fga: per("fga"),
    tpm: per("tpm"),
    tpa: per("tpa"),
    ftm: per("ftm"),
    fta: per("fta"),
    fgPct: pct(total.fgm, total.fga),
    tpPct: pct(total.tpm, total.tpa),
    ftPct: pct(total.ftm, total.fta),
    efgPct: pct(total.fgm + 0.5 * total.tpm, total.fga),
    tsPct: pct(total.pts, 2 * (total.fga + 0.44 * total.fta)),
    threeRate: pct(total.tpa, total.fga),
    ftRate: pct(total.fta, total.fga),
    astTo: ratio(total.ast, total.tov),
  };
}

export type PlayerStats = ReturnType<typeof playerStats> & {};

/** A player's averages and advanced stats over their games (newest first); undefined without games. */
export function playerStats(rows: PlayerGame[]) {
  if (!rows.length) return undefined;
  const games = rows.length;
  const p = sum(rows.map((r) => r.player));
  const tm = sum(rows.map((r) => r.team));
  const op = sum(rows.map((r) => r.opp));
  const min = rows.reduce((s, r) => s + r.player.min, 0);
  const teamMin = rows.reduce((s, r) => s + r.team.min, 0);
  const oppPoss = rows.reduce((s, r) => s + possessions(r.opp, r.team), 0);
  // The share of the team's time they were on the floor: minutes over a fifth of the team's minutes.
  const onFloor = teamMin > 0 ? min / (teamMin / 5) : 0;
  return {
    games,
    starts: rows.filter((r) => r.player.starter).length,
    min: min / games,
    ...shared(p, games),
    plusMinus: rows.reduce((s, r) => s + r.player.pm, 0) / games,
    gameScore: rows.reduce((s, r) => s + gameScore(r.player), 0) / games,
    doubleDoubles: rows.filter((r) => doubleDigits(r.player) >= 2).length,
    tripleDoubles: rows.filter((r) => doubleDigits(r.player) >= 3).length,
    usgPct: pct(p.fga + 0.44 * p.fta + p.tov, onFloor * (tm.fga + 0.44 * tm.fta + tm.tov)),
    astPct: pct(p.ast, onFloor * tm.fgm - p.fgm),
    orebPct: pct(p.oreb, onFloor * (tm.oreb + op.dreb)),
    drebPct: pct(p.dreb, onFloor * (tm.dreb + op.oreb)),
    rebPct: pct(p.reb, onFloor * (tm.reb + op.reb)),
    stlPct: pct(p.stl, onFloor * oppPoss),
    blkPct: pct(p.blk, onFloor * (op.fga - op.tpa)),
    tovPct: pct(p.tov, p.fga + 0.44 * p.fta + p.tov),
  };
}

export type TeamStats = ReturnType<typeof teamStats> & {};

/** A team's averages, ratings and Four Factors over its games (newest first); undefined without games. */
export function teamStats(rows: TeamGame[]) {
  if (!rows.length) return undefined;
  const games = rows.length;
  const tm = sum(rows.map((r) => r.team));
  const op = sum(rows.map((r) => r.opp));
  const poss = rows.reduce((s, r) => s + possessions(r.team, r.opp), 0);
  const teamMin = rows.reduce((s, r) => s + r.team.min, 0);
  const wins = rows.filter((r) => r.team.pts > r.opp.pts).length;
  const ortg = pct(tm.pts, poss);
  const drtg = pct(op.pts, poss);
  return {
    games,
    wins,
    losses: games - wins,
    winPct: pct(wins, games),
    ...shared(tm, games),
    oppPts: op.pts / games,
    diff: (tm.pts - op.pts) / games,
    paintPts: average(rows.map((r) => r.team.paintPts)),
    fastBreakPts: average(rows.map((r) => r.team.fastBreakPts)),
    ptsOffTov: average(rows.map((r) => r.team.ptsOffTov)),
    oppPaintPts: average(rows.map((r) => r.opp.paintPts)),
    oppFastBreakPts: average(rows.map((r) => r.opp.fastBreakPts)),
    oppPtsOffTov: average(rows.map((r) => r.opp.ptsOffTov)),
    ortg,
    drtg,
    netRtg: ortg !== undefined && drtg !== undefined ? ortg - drtg : undefined,
    pace: teamMin > 0 ? (48 * poss) / (teamMin / 5) : undefined,
    astPct: pct(tm.ast, tm.fgm),
    tovPct: pct(tm.tov, tm.fga + 0.44 * tm.fta + tm.tov),
    orebPct: pct(tm.oreb, tm.oreb + op.dreb),
    drebPct: pct(tm.dreb, tm.dreb + op.oreb),
    oppFgPct: pct(op.fgm, op.fga),
    oppTpPct: pct(op.tpm, op.tpa),
    oppEfgPct: pct(op.fgm + 0.5 * op.tpm, op.fga),
    oppTovPct: pct(op.tov, op.fga + 0.44 * op.fta + op.tov),
    oppFtRate: pct(op.fta, op.fga),
  };
}
