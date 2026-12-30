import "server-only";

import { recentMoves, type MoveReport } from "@/features/brief/api";
import { capStanding, currentContract } from "@/features/salaries/api";
import type { PlayerRow } from "@/features/stats/api";
import { teamName } from "@/i18n/names";
import { playerZhName } from "@/i18n/player-names";
import { getAllPlayers } from "@/lib/espn/client";
import { easternDay, type CapFacts, type GameFacts, type MoveFacts, type StatFacts } from "./grounding";

/** How far back a prep looks for moves: two weeks covers the time since either team's last game. */
export const MOVES_DAYS = 14;
/** Players a move lists, most important first. */
const PLAYERS_PER_MOVE = 8;

const LINE_ZH = {
  minimum: "工资下限",
  cap: "工资帽",
  tax: "奢侈税线",
  firstApron: "第一土豪线",
  secondApron: "第二土豪线",
} as const;

const teamZh = (id: string) => teamName({ id, name: id }, "zh");

/**
 * Both teams' trades and signings of the last two weeks, from the brief's stories (so reports count before ESPN's
 * transactions list them), with each player's contract, team on ESPN's rosters and season, and both payrolls
 * against the cap lines when there are moves. The reader's own read; nothing when the brief isn't set up.
 */
export async function movesFacts(
  teamIds: [string, string],
  today: string,
  stats: (id: string) => PlayerRow | undefined,
  statFacts: (row: PlayerRow | undefined) => StatFacts | undefined,
): Promise<Pick<GameFacts, "moves" | "cap">> {
  const since = new Date(Date.now() - MOVES_DAYS * 86_400_000).toISOString();
  const reports = await recentMoves(teamIds, since);
  if (!reports.length) return { moves: [] };
  const [rostered, cap] = await Promise.all([
    getAllPlayers().catch(() => []),
    capStanding(teamIds, today).catch((error: unknown) => {
      console.error("Prep grounding: cap standing failed", error);
      return undefined;
    }),
  ]);
  const team = new Map(rostered.map((p) => [p.id, p]));
  const moves = reports.map((m) => moveFacts(m, today, (id) => team.get(id), stats, statFacts));
  const lines = cap?.levels && {
    season: `${cap.end - 1}-${String(cap.end % 100).padStart(2, "0")}`,
    cap: cap.levels.cap,
    tax: cap.levels.tax,
    firstApron: cap.levels.firstApron,
    secondApron: cap.levels.secondApron,
    projected: cap.levels.projected,
  };
  const teams: CapFacts[] = (cap?.teams ?? []).map((t) => ({
    team: teamZh(t.team),
    payroll: t.payroll,
    over: t.position?.over && LINE_ZH[t.position.over],
    next: t.position?.next && { line: LINE_ZH[t.position.next.line], by: t.position.next.by },
  }));
  return { moves, cap: { lines, teams } };
}

function moveFacts(
  m: MoveReport,
  today: string,
  rostered: (id: string) => { name: string; teamId?: string } | undefined,
  stats: (id: string) => PlayerRow | undefined,
  statFacts: (row: PlayerRow | undefined) => StatFacts | undefined,
): MoveFacts {
  return {
    topic: m.topic === "trade" || m.topic === "signing" || m.topic === "extension" ? m.topic : "release",
    status: m.label.kind,
    reporter: m.reporter,
    day: easternDay(m.firstAt),
    teams: m.teams.map(teamZh),
    headline: m.headline,
    players: m.players.slice(0, PLAYERS_PER_MOVE).map((id) => {
      const espn = rostered(id);
      const contract = currentContract(id, today);
      const row = stats(id);
      return {
        name: espn?.name ?? row?.name ?? contract?.name ?? id,
        zh: playerZhName(id),
        team: espn?.teamId ? teamZh(espn.teamId) : undefined,
        salary: contract?.salary,
        later: contract?.future,
        season: statFacts(row),
      };
    }),
    sources: m.sources.map((s) => ({
      outlet: s.transaction ? "ESPN 官方交易记录" : s.outlet,
      day: easternDay(s.publishedAt),
      title: s.title,
      reporter: s.reporter,
      text: s.text,
    })),
  };
}
