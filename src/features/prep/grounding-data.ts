import "server-only";

import { dayIn } from "@/features/calendar/model";
import { recentForm } from "@/features/games/form";
import { gameMilestones } from "@/features/milestones/api";
import { describeContext, orderedItems } from "@/features/milestones/view";
import { describeItem } from "@/features/milestones/describe";
import { getRecords } from "@/features/records/api";
import type { Milestone } from "@/features/records/model";
import { leagueStats, type PlayerRow, type TeamRow } from "@/features/stats/api";
import { coachingStaff } from "@/features/teams/coaches";
import { recentTransactions } from "@/features/transactions/api";
import { zh as zhMessages } from "@/i18n/messages/zh";
import { teamName } from "@/i18n/names";
import { playerZhName } from "@/i18n/player-names";
import { createTranslator } from "@/i18n/translator";
import {
  getBoxScore,
  getHeadCoach,
  getRoster,
  getStandings,
  getTeam,
  getTeamRanks,
  getTeamSchedule,
} from "@/lib/espn/client";
import type { Game, PlayerSummary, Standings, TeamRank } from "@/lib/nba/types";
import { easternDay, type GameFacts, type PlayerFacts, type TeamFacts, type TeamStatFacts } from "./grounding";
import { movesFacts } from "./moves-data";
import { numberFormat } from "@/lib/intl";

/** How long the site's own data may take before the run goes ahead without the slow parts. */
const GROUNDING_TIMEOUT_MS = 20_000;

type League = Awaited<ReturnType<typeof leagueStats>>;

/** A read that may fail or be slow: undefined instead, and its label noted as missing. */
async function attempt<T>(label: string, missing: string[], read: () => Promise<T>): Promise<T | undefined> {
  const failed = Symbol("failed");
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof failed>((resolve) => {
    timer = setTimeout(() => resolve(failed), GROUNDING_TIMEOUT_MS);
  });
  const result = read().catch((error: unknown): typeof failed => {
    console.error(`Prep grounding: ${label} failed`, error);
    return failed;
  });
  const value = await Promise.race([result, timeout]);
  clearTimeout(timer);
  if (value === failed) {
    missing.push(label);
    return undefined;
  }
  return value;
}

const CAREER_ZH: Record<string, string> = {
  points: "得分",
  rebounds: "篮板",
  assists: "助攻",
  steals: "抢断",
  blocks: "盖帽",
  threePointers: "三分命中",
  tripleDoubles: "三双",
  doubleDoubles: "两双",
  turnovers: "失误",
  fouls: "犯规",
  technicalFouls: "技术犯规",
  flagrantFouls: "恶意犯规",
};

const zhName = (p: { espnId?: string; name: string }) => {
  const zh = p.espnId && playerZhName(p.espnId);
  return zh ? `${zh}（${p.name}）` : p.name;
};

/** "勒布朗·詹姆斯（LeBron James）生涯得分 42,184，再得 120 分超越 … 升至历史第 1". */
function milestoneLine(m: Milestone, passed: boolean): string {
  const stat = CAREER_ZH[m.key] ?? m.key;
  const total = numberFormat("en-US").format(m.player.total);
  return passed
    ? `${zhName(m.player)} 本赛季生涯${stat}已超越 ${zhName(m.other)}，升至历史第 ${m.rank}（现 ${total}）`
    : `${zhName(m.player)} 生涯${stat} ${total}，再有 ${m.needed} 就超越 ${zhName(m.other)}，升至历史第 ${m.rank}`;
}

/** The game's milestones within reach, in the card's Chinese words with what each is measured from. */
function withinReach(data: Awaited<ReturnType<typeof gameMilestones>>): string[] {
  if (data.notCounted) return [];
  const ctx = describeContext(data, "zh", createTranslator(zhMessages));
  return orderedItems(data).map(({ item, player, basis }) => {
    const d = describeItem(item, basis.baseline, basis.fetchedAt, ctx, player.injury);
    const reach = item.kind === "streak" && !item.reach ? "" : item.reach === "likely" ? "（很可能）" : "（有机会）";
    return `${d.text}${reach}：${[...d.basis, ...d.warnings].join("；")}`.replaceAll("\u00a0", " ");
  });
}

function teamStatFacts(row: TeamRow | undefined): TeamStatFacts | undefined {
  const s = row?.stats;
  return (
    s && {
      games: s.games,
      pts: s.pts,
      oppPts: s.oppPts,
      ortg: s.ortg,
      drtg: s.drtg,
      netRtg: s.netRtg,
      pace: s.pace,
      tpPct: s.tpPct,
    }
  );
}

function playerStatFacts(row: PlayerRow | undefined) {
  const s = row?.stats;
  return (
    s && {
      games: s.games,
      min: s.min,
      pts: s.pts,
      reb: s.reb,
      ast: s.ast,
      fgPct: s.fgPct,
      tpPct: s.tpPct,
    }
  );
}

async function teamFacts(
  teamId: string,
  game: Game,
  ctx: {
    standings?: Standings;
    ranks?: Record<string, TeamRank>;
    season?: League;
    last5?: League;
    last10?: League;
    today: string;
    missing: string[];
  },
): Promise<{ facts: TeamFacts; schedule?: Game[] }> {
  const { missing, today } = ctx;
  const label = (what: string) => `${teamName({ id: teamId, name: teamId }, "zh")}${what}`;
  const [team, roster, schedule, head, transactions] = await Promise.all([
    attempt(label("球队信息"), missing, () => getTeam(teamId)),
    attempt(label("阵容"), missing, () => getRoster(teamId)),
    attempt(label("赛程"), missing, () => getTeamSchedule(teamId)),
    attempt(label("主教练"), missing, () => getHeadCoach(teamId)),
    attempt(label("交易记录"), missing, () => {
      const since = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10);
      return recentTransactions(today, since, teamId);
    }),
  ]);
  const side = game.home.team.id === teamId ? game.home : game.away;
  const before = (schedule ?? []).filter((g) => g.date < game.date);
  const past = before.filter((g) => g.state === "post").reverse();
  const latest = past[0];
  const box = latest ? await attempt(label("上一场技术统计"), missing, () => getBoxScore(latest.id)) : undefined;
  const starters = new Set(
    (box?.teams.find((t) => t.id === teamId)?.players ?? []).filter((p) => p.starter).map((p) => p.id),
  );
  const stats = (league: League | undefined, id: string) => league?.players.find((p) => p.id === id);
  const players: PlayerFacts[] = (roster ?? [])
    .map((p: PlayerSummary) => ({
      id: p.id,
      name: p.name,
      zh: playerZhName(p.id),
      jersey: p.jersey,
      position: p.position,
      age: p.age,
      birthDate: p.birthDate,
      injury: p.injuryStatus,
      startedLastGame: starters.has(p.id),
      season: playerStatFacts(stats(ctx.season, p.id)),
      last5: playerStatFacts(stats(ctx.last5, p.id)),
    }))
    // Who matters most first: starters, then by minutes this season.
    .sort(
      (a, b) => Number(b.startedLastGame) - Number(a.startedLastGame) || (b.season?.min ?? 0) - (a.season?.min ?? 0),
    );
  const row = ctx.standings?.conferences.flatMap((c) => c.rows).find((r) => r.team.id === teamId);
  const rank = ctx.ranks?.[teamId];
  const opponentName = (g: Game) => {
    const them = g.home.team.id === teamId ? g.away.team : g.home.team;
    return teamName(them, "zh");
  };
  const form = recentForm(past, teamId);
  const next = (schedule ?? []).find((g) => g.date > game.date);
  const coach = coachingStaff(teamId, head).head;
  const restDays = latest
    ? Math.round(
        (Date.parse(`${easternDay(game.date)}T00:00:00Z`) - Date.parse(`${easternDay(latest.date)}T00:00:00Z`)) /
          86_400_000,
      )
    : undefined;
  return {
    schedule,
    facts: {
      id: teamId,
      name: team?.name ?? side.team.name,
      zh: teamName(side.team, "zh"),
      abbreviation: side.team.abbreviation,
      record: team?.record && {
        overall: team.record.overall.summary,
        home: team.record.home?.summary,
        road: team.record.road?.summary,
      },
      rank: rank && {
        conference: rank.conference,
        seed: rank.conferenceRank,
        division: rank.division,
        divisionRank: rank.divisionRank,
      },
      standing: row && { gamesBehind: row.gamesBehind, streak: row.streak, lastTen: row.lastTen },
      coach: coach && { name: coach.name, zh: coach.zh },
      lastGames: form.games.map((g) => {
        const us = g.home.team.id === teamId ? g.home : g.away;
        const them = g.home.team.id === teamId ? g.away : g.home;
        return {
          day: easternDay(g.date),
          opponent: opponentName(g),
          home: g.home.team.id === teamId,
          won: us.winner === true,
          score: `${us.score ?? "-"}-${them.score ?? "-"}`,
        };
      }),
      restDays,
      next: next && { day: easternDay(next.date), opponent: opponentName(next), home: next.home.team.id === teamId },
      season: teamStatFacts(ctx.season?.teams.find((t) => t.id === teamId)),
      last10: teamStatFacts(ctx.last10?.teams.find((t) => t.id === teamId)),
      players,
      transactions: (transactions ?? [])
        .flatMap((e) =>
          e.notes.filter((n) => !n.teamId || n.teamId === teamId).map((n) => ({ day: e.date, note: n.note })),
        )
        .slice(0, 12),
    },
  };
}

/**
 * Everything the site knows about a game, for grounding a prep: both teams' records, ranks, form, rest,
 * rosters with injuries and numbers, transactions, the season series and milestones in reach. A part that
 * fails or is slow is left out and listed in `missing`, so the run still goes ahead.
 */
export async function gameFacts(game: Game, timeZone: string): Promise<GameFacts> {
  const missing: string[] = [];
  const today = dayIn(new Date().toISOString(), timeZone);
  const [standings, ranks, season, last5, last10, records, inReach] = await Promise.all([
    attempt("联盟排名", missing, () => getStandings()),
    attempt("分区排名", missing, () => getTeamRanks()),
    attempt("本赛季数据", missing, () => leagueStats("regular", "season", today)),
    attempt("近5场数据", missing, () => leagueStats("regular", "5", today)),
    attempt("近10场数据", missing, () => leagueStats("regular", "10", today)),
    attempt("历史纪录榜", missing, () => getRecords(today)),
    attempt("里程碑", missing, () => gameMilestones(game, today)),
  ]);
  const ctx = { standings, ranks, season, last5, last10, today, missing };
  const [home, away, moves] = await Promise.all([
    teamFacts(game.home.team.id, game, ctx),
    teamFacts(game.away.team.id, game, ctx),
    // Trades and signings, reported or official: ESPN's transactions list lags, the brief's stories don't.
    attempt("近期交易与签约（新闻报道）", missing, () =>
      movesFacts(
        [game.home.team.id, game.away.team.id],
        today,
        (id) => season?.players.find((p) => p.id === id),
        playerStatFacts,
      ),
    ),
  ]);
  const inGame = new Set([...home.facts.players, ...away.facts.players].map((p) => p.id));
  const involved = (m: Milestone) => Boolean(m.player.espnId && inGame.has(m.player.espnId));
  const milestones = [
    // What is within reach tonight, worked out as the Prep tab's card shows it, numbers and basis included.
    ...(inReach ? withinReach(inReach) : (records?.next ?? []).filter(involved).map((m) => milestoneLine(m, false))),
    ...(records?.passes ?? [])
      .filter(involved)
      .slice(0, 8)
      .map((m) => milestoneLine(m, true)),
  ];
  const series = (home.schedule ?? [])
    .filter((g) => g.home.team.id === game.away.team.id || g.away.team.id === game.away.team.id)
    .map((g) => ({
      day: easternDay(g.date),
      home: teamName(g.home.team, "zh"),
      away: teamName(g.away.team, "zh"),
      score: g.state === "post" ? `${g.away.score ?? "-"}-${g.home.score ?? "-"}` : undefined,
    }));
  return {
    id: game.id,
    date: game.date,
    state: game.state,
    venue: game.venue?.name,
    city: game.venue?.city,
    neutralSite: game.neutralSite,
    note: game.note,
    broadcasts: game.broadcasts,
    home: home.facts,
    away: away.facts,
    series,
    moves: moves?.moves ?? [],
    cap: moves?.cap,
    milestones,
    missing,
  };
}
