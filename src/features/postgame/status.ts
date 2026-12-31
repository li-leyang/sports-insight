/**
 * Where a game's post-game interview stands, and whose questions to keep fresh. Pure, shared by the server, the
 * tab and the page, unit tested in tests/unit/postgame-status.test.ts.
 */
import { DUAL_MODE_MARGIN, isDualMode, type GameClock } from "./checkpoints";

/** An interview she didn't finish is done by itself this long after ESPN's final. */
export const AUTO_DONE_AFTER_MS = 2 * 60 * 60_000;
/** Without an end time from ESPN, a final game counts as ended this long after tip-off (a long game's length). */
const ENDED_BY_MS = 4 * 60 * 60_000;

/** Not started (nothing to do yet), on (from tip-off until it is done), done (archived). */
export type InterviewStatus = "upcoming" | "live" | "done";

/** When an interview is done by itself: 2 hours after the game ended, once that is known. */
export function autoDoneAt(game: { state: string; date?: string; endedAt?: string }): string | undefined {
  if (game.state !== "post") return undefined;
  const ended = game.endedAt ? Date.parse(game.endedAt) : game.date ? Date.parse(game.date) + ENDED_BY_MS : Number.NaN;
  return Number.isNaN(ended) ? undefined : new Date(ended + AUTO_DONE_AFTER_MS).toISOString();
}

/**
 * The interview's status: done once she finished it or 2 hours after the final; upcoming before tip-off (the
 * workspace opens when the game starts); else on.
 */
export function interviewStatus(
  game: { state: "pre" | "in" | "post"; date?: string; endedAt?: string },
  session: { doneAt?: string } | undefined,
  now: number,
): InterviewStatus {
  if (session?.doneAt) return "done";
  if (game.state === "pre") return "upcoming";
  const auto = autoDoneAt(game);
  return auto && now >= Date.parse(auto) ? "done" : "live";
}

/** The team ahead, or none while tied. */
function leaderOf(game: GameClock, ids: { home: string; away: string }): string | undefined {
  return game.homeScore > game.awayScore ? ids.home : game.awayScore > game.homeScore ? ids.away : undefined;
}

/**
 * The team she interviews: the winner once it is over (interviews are with the winning team); before that the
 * one she chose, else the team ahead (home while tied).
 */
export function interviewTeam(
  game: GameClock,
  ids: { home: string; away: string },
  chosen?: string,
  winner?: string,
): string {
  if (game.state === "post") return winner ?? leaderOf(game, ids) ?? chosen ?? ids.home;
  if (chosen === ids.home || chosen === ids.away) return chosen;
  return leaderOf(game, ids) ?? ids.home;
}

/**
 * The teams whose questions are kept fresh, the interviewed team first: in a close game late (dual mode) both,
 * as the winner isn't decided; otherwise the interviewed team. None before tip-off.
 */
export function teamsToPrepare(
  game: GameClock,
  ids: { home: string; away: string },
  chosen?: string,
  winner?: string,
): string[] {
  if (game.state === "pre") return [];
  const first = interviewTeam(game, ids, chosen, winner);
  const other = first === ids.home ? ids.away : ids.home;
  return game.state === "in" && isDualMode(game) ? [first, other] : [first];
}

/**
 * Whether a set was written for the game as it stands: the same score and the same part of the game. Otherwise
 * the page says the score has moved since, so she knows to write it again.
 */
export function isCurrent(
  snapshot: { state?: string; home?: { score: number }; away?: { score: number } } | undefined,
  game: { state: string; home: { score: number }; away: { score: number } } | undefined,
): boolean {
  if (!snapshot?.home || !snapshot.away || !game) return false;
  if (game.state === "post" && snapshot.state !== "post") return false;
  return snapshot.home.score === game.home.score && snapshot.away.score === game.away.score;
}

/** The game as a set was written against it, as far as telling moments apart goes. */
type MomentOf = {
  state?: string;
  period?: number;
  clock?: string;
  home?: { score: number };
  away?: { score: number };
};

/**
 * Whether a set was written at this very moment: the same score, period, clock and part of the game. Writing it
 * again would give the same questions, so her "Generate" leaves it (unless she insists).
 */
export function sameMoment(snapshot: MomentOf | undefined, game: MomentOf | undefined): boolean {
  if (!snapshot?.home || !snapshot.away || !game?.home || !game.away) return false;
  if (snapshot.state !== game.state) return false;
  if (snapshot.home.score !== game.home.score || snapshot.away.score !== game.away.score) return false;
  // After the final the clock doesn't matter.
  if (game.state === "post") return true;
  return snapshot.period === game.period && (snapshot.clock ?? "") === (game.clock ?? "");
}

/** What one run writes: a set for each of these players, and the team set of each of these teams. */
export interface RunPlan {
  playerIds: string[];
  teamIds: string[];
}

interface PlanSet {
  scenario: "player" | "team";
  teamId: string;
  playerId?: string;
  createdAt: string;
  snapshot?: MomentOf;
}

/** The newest set for a player, or for a team's own questions. */
function newestSet<T extends PlanSet>(sets: T[], scope: { playerId: string } | { teamId: string }): T | undefined {
  let newest: T | undefined;
  for (const s of sets) {
    const mine =
      "playerId" in scope ? s.playerId === scope.playerId : s.scenario === "team" && s.teamId === scope.teamId;
    if (mine && (!newest || s.createdAt > newest.createdAt)) newest = s;
  }
  return newest;
}

/**
 * What her "Generate" writes, in one model call: every ticked player (either team) and the team questions of each
 * team she prepares or has ticked players on, the interviewed team first. Those already written at this very
 * moment are left out unless she insists (`force`); nothing left means the questions are up to date.
 */
export function generatePlan(input: {
  sets: PlanSet[];
  ticked: { teamId: string; playerId: string }[];
  /** The teams to prepare (teamsToPrepare), the interviewed one first. */
  teams: string[];
  game: MomentOf;
  /** The players PR assigned: their sets come first. */
  confirmed?: string[];
  force?: boolean;
  /** Only these players, no team questions: PR's pick, just confirmed. */
  only?: string[];
}): RunPlan {
  const { sets, ticked, teams, game, confirmed = [], force, only } = input;
  const stale = (s: PlanSet | undefined) => force || !sameMoment(s?.snapshot, game);
  const ordered = ticked
    .filter((e) => !only || only.includes(e.playerId))
    .sort(
      (a, b) =>
        Number(confirmed.includes(b.playerId)) - Number(confirmed.includes(a.playerId)) ||
        rank(teams, a.teamId) - rank(teams, b.teamId),
    );
  const teamIds = only ? [] : [...new Set([...teams, ...ordered.map((e) => e.teamId)])];
  return {
    playerIds: ordered.filter((e) => stale(newestSet(sets, { playerId: e.playerId }))).map((e) => e.playerId),
    teamIds: teamIds.filter((id) => stale(newestSet(sets, { teamId: id }))),
  };
}

const rank = (teams: string[], id: string) => (teams.includes(id) ? teams.indexOf(id) : teams.length);

/**
 * The teams a key moment writes for: both when the game is close (within `DUAL_MODE_MARGIN`, tied included), the
 * team ahead otherwise (the winner once over). The team ahead comes first.
 */
export function checkpointTeams(game: GameClock, ids: { home: string; away: string }, winner?: string): string[] {
  const ahead = (game.state === "post" ? winner : undefined) ?? leaderOf(game, ids) ?? ids.home;
  const other = ahead === ids.home ? ids.away : ids.home;
  const close = game.state === "in" && Math.abs(game.homeScore - game.awayScore) <= DUAL_MODE_MARGIN;
  return close ? [ahead, other] : [ahead];
}

/**
 * What a key moment writes by itself, in one call: every player she ticked on the teams it writes for
 * (checkpointTeams), PR's pick always (he is the one she interviews), and the own questions of those teams she has
 * players or questions on. Only what has no questions for this score yet: the same score twice writes nothing.
 * Empty when there is nothing to write.
 */
export function checkpointPlan(input: {
  sets: PlanSet[];
  ticked: { teamId: string; playerId: string }[];
  teams: string[];
  game: MomentOf & { state: string; home: { score: number }; away: { score: number } };
  /** PR's picks: always written for. */
  confirmed?: string[];
}): RunPlan {
  const { sets, ticked, teams, game, confirmed = [] } = input;
  const due = (s: PlanSet | undefined) => !s || !isCurrent(s.snapshot, game);
  const players = ticked
    .filter((e) => teams.includes(e.teamId) || confirmed.includes(e.playerId))
    .sort(
      (a, b) =>
        Number(confirmed.includes(b.playerId)) - Number(confirmed.includes(a.playerId)) ||
        rank(teams, a.teamId) - rank(teams, b.teamId),
    )
    .filter((e) => due(newestSet(sets, { playerId: e.playerId })));
  // A team's own questions come with its players: none for a team she has nobody ticked on and no questions for.
  const wanted = teams.filter(
    (id) => ticked.some((e) => e.teamId === id) || newestSet(sets, { teamId: id }) !== undefined,
  );
  return {
    playerIds: players.map((e) => e.playerId),
    teamIds: wanted.filter((id) => due(newestSet(sets, { teamId: id }))),
  };
}

export const isEmptyPlan = (plan: RunPlan) => !plan.playerIds.length && !plan.teamIds.length;

/** How many sets of each player and of each team's own are kept: the newest, and the one before to compare. */
const SETS_KEPT = 2;

/**
 * The sets the database keeps (its trigger deletes the rest): the 2 newest of each player and of each team's own,
 * newest first. The page holds the same, so a set the database dropped doesn't linger on screen.
 */
export function keepNewest<T extends PlanSet>(sets: T[]): T[] {
  const count = new Map<string, number>();
  return [...sets]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .filter((s) => {
      const scope = `${s.teamId}:${s.scenario}:${s.playerId ?? ""}`;
      const n = (count.get(scope) ?? 0) + 1;
      count.set(scope, n);
      return n <= SETS_KEPT;
    });
}
