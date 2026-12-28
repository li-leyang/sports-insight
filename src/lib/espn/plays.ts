/**
 * Reading a game's play-by-play: who was on the floor for every play, which stretch was garbage time, and
 * what each player's team and its opponent did while they were out there. Pure functions over ESPN's plays
 * and the game's box score, unit tested in tests/unit/espn-plays.test.ts.
 */
import { possessions } from "@/lib/nba/possessions";
import type { BoxLine, BoxScore, OnFloor, PartLine } from "@/lib/nba/types";
import type { RawPlay } from "./schemas";

type Stat = keyof BoxLine;
const STATS: Stat[] = [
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
];

export const emptyLine = (): BoxLine => Object.fromEntries(STATS.map((k) => [k, 0])) as unknown as BoxLine;
const emptyPart = (): PartLine => ({ ...emptyLine(), min: 0 });

/** One number a play adds to a team's line, and to a player's when it is theirs (not a team rebound). */
export interface Credit {
  team: string;
  player?: string;
  stat: Stat;
  n: number;
}

/** Fouls that are charged to a player as personal fouls: every kind but technicals. */
const isPersonalFoul = (type: string) =>
  (/Foul/.test(type) || type === "Offensive Charge") && !/Technical|Turnover/.test(type);
const isTurnover = (type: string) => /Turnover/.test(type) || type === "Traveling";

/**
 * What a play adds to the box score. `teamOf` gives each player's team. Shots name the shooter first, then
 * an assister (made) or a blocker (missed); turnovers name a stealer second.
 */
export function credits(play: RawPlay, teamOf: Map<string, string>): Credit[] {
  const type = play.type.text.replace(/\s+/g, " ").trim();
  const [first, second] = play.participants.map((p) => p.athlete.id);
  const team = (first && teamOf.get(first)) || play.team?.id;
  if (!team) return [];
  const own = (stat: Stat, n = 1): Credit => ({ team, player: first, stat, n });
  const other = (stat: Stat): Credit[] => {
    const theirs = second && teamOf.get(second);
    return theirs ? [{ team: theirs, player: second, stat, n: 1 }] : [];
  };
  if (/^Free Throw/.test(type))
    return play.scoringPlay ? [own("fta"), own("ftm"), own("pts", play.scoreValue)] : [own("fta")];
  if (play.shootingPlay && play.pointsAttempted >= 2) {
    const three = play.pointsAttempted === 3;
    const tries = [own("fga"), ...(three ? [own("tpa")] : [])];
    if (play.scoringPlay)
      return [...tries, own("fgm"), ...(three ? [own("tpm")] : []), own("pts", play.scoreValue), ...other("ast")];
    return [...tries, ...(/ blocks /.test(play.text) ? other("blk") : [])];
  }
  if (type === "Offensive Rebound" || type === "Defensive Rebound") {
    // A team rebound isn't in the box score: a team's rebounds there are its players'.
    return first ? [own(type === "Offensive Rebound" ? "oreb" : "dreb"), own("reb")] : [];
  }
  if (isTurnover(type))
    return [first ? own("tov") : { team, stat: "tov", n: 1 }, ...(/steals/.test(play.text) ? other("stl") : [])];
  if (first && isPersonalFoul(type)) return [own("pf")];
  return [];
}

/** Seconds left in the period from ESPN's clock: "11:43", or "45.2" in the last minute. */
export function secondsLeft(clock: string): number {
  const [a, b] = clock.split(":");
  return b === undefined ? Number(a) || 0 : Number(a) * 60 + Number(b);
}
const periodLength = (period: number) => (period <= 4 ? 720 : 300);

/**
 * Garbage time, as Cleaning the Glass defines it: in the fourth quarter, a lead of 25 or more with 12 to 9
 * minutes left, 20 or more with 9 to 6 left, or 10 or more in the last 6, with no more than two starters on
 * the floor between both teams. Overtime never is.
 */
export function isGarbageTime(period: number, left: number, margin: number, startersOn: number): boolean {
  if (period !== 4 || startersOn > 2) return false;
  return margin >= (left > 540 ? 25 : left > 360 ? 20 : 10);
}

/** Plays that place a player on the floor: anything but a technical, an ejection or a review. */
const placesOnFloor = (type: string) => !/Technical|Ejection|Ejected|Review|Challenge|Timeout/i.test(type);
const isSub = (play: RawPlay) => play.type.text === "Substitution";

export interface PlaysReading {
  /** Each player's line in garbage time, and on the floor outside it. */
  garbage: Map<string, PartLine>;
  on: Map<string, OnFloor>;
  /** Each team's garbage-time line. */
  teamGarbage: Map<string, PartLine>;
  /** Each player's whole game as the plays tell it: a check against the box score. */
  whole: Map<string, PartLine>;
  teamWhole: Map<string, BoxLine>;
  /** Outside garbage time, each set of ten on the floor: the box score's teams' fives, lines and minutes. */
  stints: Stretch[];
}

/** A stint as read: both teams' lines, and the minutes. */
export interface Stretch {
  players: [string[], string[]];
  lines: [BoxLine, BoxLine];
  min: number;
}

/** Reads a game's plays against its box score (for the teams, players and starters). */
export function readPlays(box: BoxScore, plays: RawPlay[]): PlaysReading {
  const teamOf = new Map(box.teams.flatMap((t) => t.players.map((p) => [p.id, t.id] as const)));
  const ids = box.teams.map((t) => t.id);
  const opponent = (team: string) => (team === ids[0] ? ids[1] : ids[0]);
  const starters = new Set(box.teams.flatMap((t) => t.players.filter((p) => p.starter).map((p) => p.id)));

  const garbage = new Map<string, PartLine>();
  const on = new Map<string, OnFloor>();
  const teamGarbage = new Map(ids.map((id) => [id, emptyPart()]));
  const whole = new Map<string, PartLine>();
  const teamWhole = new Map(ids.map((id) => [id, emptyLine()]));
  const entry = <V>(map: Map<string, V>, id: string, make: () => V) => {
    let v = map.get(id);
    if (!v) map.set(id, (v = make()));
    return v;
  };

  const floor = new Map(ids.map((id) => [id, new Set<string>()]));
  const stints = new Map<string, Stretch>();
  const stint = () => {
    const players = ids.map((t) => [...floor.get(t)!].sort()) as [string[], string[]];
    const key = players.map((p) => p.join(",")).join("|");
    return entry(stints, key, () => ({ players, lines: [emptyLine(), emptyLine()], min: 0 }));
  };
  const lastSeen = new Map<string, number>();
  let score = { home: 0, away: 0 };
  const periods = [...new Set(plays.map((p) => p.period.number))].sort((a, b) => a - b);

  for (const period of periods) {
    const inPeriod = plays.filter((p) => p.period.number === period);
    // Who started the period: those whose first play in it isn't coming on (ESPN doesn't list them).
    for (const team of ids) {
      const seen = new Set<string>();
      const start: string[] = [];
      for (const play of inPeriod) {
        const people = play.participants.map((p) => p.athlete.id).filter((id) => teamOf.get(id) === team);
        if (isSub(play)) {
          const [enter, leave] = play.participants.map((p) => p.athlete.id);
          if (leave && teamOf.get(leave) === team && !seen.has(leave)) start.push(leave);
          for (const id of [leave, enter]) if (id) seen.add(id);
        } else if (placesOnFloor(play.type.text)) {
          for (const id of people) {
            if (!seen.has(id)) start.push(id);
            seen.add(id);
          }
        }
      }
      // Someone who played the whole period without a play on record: carried over from the last one.
      const before =
        period === periods[0] ? [...starters].filter((id) => teamOf.get(id) === team) : [...floor.get(team)!];
      for (const id of before) if (start.length < 5 && !seen.has(id)) start.push(id);
      floor.set(team, new Set(start.slice(0, 5)));
    }

    const length = periodLength(period);
    let clock = length;
    const state = () => {
      const startersOn = ids.reduce((n, t) => n + [...floor.get(t)!].filter((id) => starters.has(id)).length, 0);
      return isGarbageTime(period, clock, Math.abs(score.home - score.away), startersOn);
    };
    let inGarbage = state();
    const elapsed = (seconds: number) => {
      const min = seconds / 60;
      for (const team of ids) {
        for (const id of floor.get(team)!) {
          entry(whole, id, emptyPart).min += min;
          if (inGarbage) entry(garbage, id, emptyPart).min += min;
          else entry(on, id, () => ({ min: 0, team: emptyLine(), opp: emptyLine() })).min += min;
        }
        if (inGarbage) teamGarbage.get(team)!.min += 5 * min;
      }
      if (!inGarbage) stint().min += min;
    };

    for (const play of inPeriod) {
      const left = Math.min(length, Math.max(0, secondsLeft(play.clock.displayValue)));
      if (left < clock) {
        elapsed(clock - left);
        clock = left;
      }
      const time = (period - 1) * 10000 + (length - left);
      if (isSub(play)) {
        const [enter, leave] = play.participants.map((p) => p.athlete.id);
        const team = (enter && teamOf.get(enter)) || (leave && teamOf.get(leave));
        if (team) {
          if (leave) floor.get(team)!.delete(leave);
          if (enter) floor.get(team)!.add(enter);
          if (enter) lastSeen.set(enter, time);
        }
      } else if (placesOnFloor(play.type.text)) {
        // A player in a play but not on the floor came on without a substitution on record: they replace
        // the teammate gone longest without one.
        for (const id of play.participants.map((p) => p.athlete.id)) {
          const team = teamOf.get(id);
          if (!team) continue;
          lastSeen.set(id, time);
          const five = floor.get(team)!;
          if (five.has(id)) continue;
          five.add(id);
          if (five.size > 5) {
            const idle = [...five]
              .filter((p) => p !== id)
              .sort((a, b) => (lastSeen.get(a) ?? -1) - (lastSeen.get(b) ?? -1))[0];
            five.delete(idle);
          }
        }
      }
      for (const c of credits(play, teamOf)) {
        if (c.player) entry(whole, c.player, emptyPart)[c.stat] += c.n;
        teamWhole.get(c.team)![c.stat] += c.n;
        if (inGarbage) {
          if (c.player) entry(garbage, c.player, emptyPart)[c.stat] += c.n;
          teamGarbage.get(c.team)![c.stat] += c.n;
        } else {
          stint().lines[ids.indexOf(c.team)][c.stat] += c.n;
          for (const id of floor.get(c.team) ?? [])
            entry(on, id, () => ({ min: 0, team: emptyLine(), opp: emptyLine() })).team[c.stat] += c.n;
          for (const id of floor.get(opponent(c.team)) ?? [])
            entry(on, id, () => ({ min: 0, team: emptyLine(), opp: emptyLine() })).opp[c.stat] += c.n;
        }
      }
      score = { home: play.homeScore, away: play.awayScore };
      inGarbage = state();
    }
    if (clock > 0) elapsed(clock);
  }
  return { garbage, on, teamGarbage, whole, teamWhole, stints: [...stints.values()] };
}

/** How far a player's minutes from the plays may be from the box score's before the reading isn't trusted. */
const MAX_MINUTES_OFF = 2;
const round = (v: number) => Math.round(v * 100) / 100;
const rounded = <T extends object>(line: T): T =>
  Object.fromEntries(Object.entries(line).map(([k, v]) => [k, typeof v === "number" ? round(v) : rounded(v)])) as T;

/**
 * The box score with garbage time and each player's time on the floor added from the plays, when they add
 * up: every player's minutes close to the box score's, and every team's points exact. Otherwise (a lineup
 * the plays lose track of, or no plays) the box score as it was.
 */
export function withPlays(box: BoxScore, plays: RawPlay[]): BoxScore {
  if (!plays.length) return box;
  const r = readPlays(box, plays);
  const trusted = box.teams.every(
    (t) =>
      r.teamWhole.get(t.id)!.pts === t.pts &&
      t.players.every((p) => Math.abs((r.whole.get(p.id)?.min ?? 0) - p.min) <= MAX_MINUTES_OFF),
  );
  if (!trusted) return box;
  const teams = box.teams.map((t) => ({
    ...t,
    garbage: rounded(r.teamGarbage.get(t.id)!),
    players: t.players.map((p) => {
      const garbage = r.garbage.get(p.id);
      const on = r.on.get(p.id);
      return { ...p, ...(garbage && { garbage: rounded(garbage) }), ...(on && { on: rounded(on) }) };
    }),
  }));
  const stints = r.stints
    .map((s) => ({
      players: s.players,
      pts: [s.lines[0].pts, s.lines[1].pts] as [number, number],
      poss: round(possessions(s.lines[0], s.lines[1])),
    }))
    .filter((s) => s.poss > 0 && s.players.every((five) => five.length === 5));
  return { ...box, teams: teams as BoxScore["teams"], stints };
}
