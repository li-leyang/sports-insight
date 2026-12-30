/**
 * The moments a box score misses, read from a game's play-by-play: scoring runs, lead changes and ties, each
 * team's biggest lead, who scored in each period, the late-game buckets and the flashpoints (technicals,
 * flagrants, ejections, challenges). Only what the plays say, so every number the model gets is ESPN's. Pure,
 * unit tested in tests/unit/postgame-moments.test.ts.
 */
import type { LiveGame, LivePlay } from "@/lib/nba/types";
import { secondsLeft } from "./checkpoints";

/** A run counts from this many points, with the other side held to `RUN_MAX_AGAINST` or fewer. */
const RUN_MIN_FOR = 10;
const RUN_MAX_AGAINST = 4;
/** Or this many unanswered. */
const RUN_MIN_UNANSWERED = 8;
/** The late stretch: the last 5 minutes of the fourth, and overtime. */
const LATE_SECONDS = 300;
const MAX_LATE_PLAYS = 30;
const MAX_FLASHPOINTS = 12;

/** Where in the game a play was: its period and clock. */
export interface Moment {
  period: number;
  clock: string;
}

export interface Run {
  teamId: string;
  for: number;
  against: number;
  start: Moment;
  end: Moment;
  /** The score (away-home) before and after it. */
  before: { home: number; away: number };
  after: { home: number; away: number };
  /** Who scored the team's points in it, most first. */
  scorers: { playerId: string; pts: number }[];
}

export interface Moments {
  runs: Run[];
  leadChanges: number;
  ties: number;
  /** Each team's biggest lead, when it had one, and when. */
  biggestLead: Record<string, { lead: number; at: Moment } | undefined>;
  /** Each player's points in each period (index 0 is the first quarter). */
  pointsByPeriod: Map<string, number[]>;
  /** The scoring plays and flashpoints of the last 5 minutes of the fourth and overtime, in order. */
  late: LivePlay[];
  flashpoints: LivePlay[];
}

const scoring = (plays: LivePlay[]) => plays.filter((p) => p.scoring && p.points > 0 && p.teamId);

/** How far into the game a play is, in seconds, for ordering (overtimes are 5 minutes). */
const elapsed = (p: Moment) => {
  const left = secondsLeft(p.clock) ?? 0;
  return p.period <= 4 ? (p.period - 1) * 720 + (720 - left) : 4 * 720 + (p.period - 5) * 300 + (300 - left);
};

/**
 * Scoring runs: stretches where one team scores at least 10 and the other 4 or fewer, or 8 or more unanswered.
 * The best (biggest difference) first, with no two overlapping; then in game order.
 */
export function findRuns(game: Pick<LiveGame, "home" | "away" | "plays">): Run[] {
  const plays = scoring(game.plays);
  const candidates: { i: number; j: number; team: string; for: number; against: number }[] = [];
  for (let i = 0; i < plays.length; i++) {
    const team = plays[i].teamId!;
    let pts = 0;
    let against = 0;
    let best: { j: number; for: number; against: number } | undefined;
    for (let j = i; j < plays.length; j++) {
      if (plays[j].teamId === team) pts += plays[j].points;
      else against += plays[j].points;
      if (against > RUN_MAX_AGAINST) break;
      // A run ends on one of its own baskets.
      if (plays[j].teamId !== team) continue;
      const counts = (against === 0 && pts >= RUN_MIN_UNANSWERED) || pts >= RUN_MIN_FOR;
      if (counts && (!best || pts - against >= best.for - best.against)) best = { j, for: pts, against };
    }
    if (best) candidates.push({ i, j: best.j, team, for: best.for, against: best.against });
  }
  candidates.sort((a, b) => b.for - b.against - (a.for - a.against) || a.i - b.i);
  const taken: { i: number; j: number }[] = [];
  const runs: Run[] = [];
  for (const c of candidates) {
    if (taken.some((t) => c.i <= t.j && c.j >= t.i)) continue;
    taken.push(c);
    const first = plays[c.i];
    const last = plays[c.j];
    const pts = new Map<string, number>();
    for (const p of plays.slice(c.i, c.j + 1)) {
      const shooter = p.playerIds[0];
      if (p.teamId === c.team && shooter) pts.set(shooter, (pts.get(shooter) ?? 0) + p.points);
    }
    const isHome = c.team === game.home.teamId;
    runs.push({
      teamId: c.team,
      for: c.for,
      against: c.against,
      start: { period: first.period, clock: first.clock },
      end: { period: last.period, clock: last.clock },
      before: {
        home: first.homeScore - (isHome ? first.points : 0),
        away: first.awayScore - (isHome ? 0 : first.points),
      },
      after: { home: last.homeScore, away: last.awayScore },
      scorers: [...pts].map(([playerId, n]) => ({ playerId, pts: n })).sort((a, b) => b.pts - a.pts),
    });
  }
  return runs.sort((a, b) => elapsed(a.start) - elapsed(b.start));
}

const FLASHPOINT = /technical|flagrant|eject|challenge|review|delay of game|clear path/i;

/** Everything in Moments from a game's plays. */
export function readMoments(game: Pick<LiveGame, "home" | "away" | "plays">): Moments {
  // A lead change is the lead passing from one team to the other, ties in between or not; a tie is the score
  // coming level after someone led.
  let leadChanges = 0;
  let ties = 0;
  let lastLeader: "home" | "away" | undefined;
  let tied = true;
  const biggestLead: Moments["biggestLead"] = { [game.home.teamId]: undefined, [game.away.teamId]: undefined };
  const pointsByPeriod = new Map<string, number[]>();
  for (const p of scoring(game.plays)) {
    const margin = p.homeScore - p.awayScore;
    const now = margin > 0 ? "home" : margin < 0 ? "away" : undefined;
    if (!now) {
      if (!tied) ties++;
      tied = true;
    } else {
      if (lastLeader && now !== lastLeader) leadChanges++;
      lastLeader = now;
      tied = false;
      const team = now === "home" ? game.home.teamId : game.away.teamId;
      const lead = Math.abs(margin);
      if (lead > (biggestLead[team]?.lead ?? 0)) biggestLead[team] = { lead, at: { period: p.period, clock: p.clock } };
    }
    const shooter = p.playerIds[0];
    if (shooter) {
      const line = pointsByPeriod.get(shooter) ?? [];
      while (line.length < p.period) line.push(0);
      line[p.period - 1] += p.points;
      pointsByPeriod.set(shooter, line);
    }
  }
  const isLate = (p: LivePlay) => p.period >= 5 || (p.period === 4 && (secondsLeft(p.clock) ?? 720) <= LATE_SECONDS);
  const flashpoints = game.plays.filter((p) => FLASHPOINT.test(p.type) || FLASHPOINT.test(p.text));
  const late = game.plays.filter((p) => isLate(p) && ((p.scoring && p.points > 0) || FLASHPOINT.test(p.type)));
  return {
    runs: findRuns(game),
    leadChanges,
    ties,
    biggestLead,
    pointsByPeriod,
    late: late.slice(-MAX_LATE_PLAYS),
    flashpoints: flashpoints.slice(-MAX_FLASHPOINTS),
  };
}
