/**
 * Her interview summary (the questions she picked, by team and player, with the moment and score each was
 * written at) and the list she sends PR, as the page shows them and as clean text to paste into a message. Pure,
 * shared by the page and the unit tests (tests/unit/postgame-summary.test.ts).
 */
import type { Locale } from "@/i18n/config";
import { momentLabel, scoreLabel } from "./components/labels";
import type { PickedQuestionView } from "./types";

/** One player's picked questions, or a team's own (no player). */
interface SummaryEntry {
  playerId?: string;
  questions: PickedQuestionView[];
}

export interface SummaryGroup {
  teamId: string;
  entries: SummaryEntry[];
}

/**
 * The picked questions by team (in `teams` order: the interviewed team first, then teams not listed) and, in each,
 * by player: PR's pick first, then the players in the order she ticked them, then anyone she has unticked since,
 * then the team's own questions. Questions stay in the order she picked them.
 */
export function summarize(
  picked: PickedQuestionView[],
  order: { teams: string[]; confirmedIds?: string[]; ticked: { playerId: string; slot: number }[] },
): SummaryGroup[] {
  const teamRank = (id: string) => (order.teams.includes(id) ? order.teams.indexOf(id) : order.teams.length);
  const slot = (id: string | undefined) => {
    if (id === undefined) return Number.MAX_SAFE_INTEGER;
    if (order.confirmedIds?.includes(id)) return -1;
    return order.ticked.find((e) => e.playerId === id)?.slot ?? 1000;
  };
  const byTeam = new Map<string, Map<string, PickedQuestionView[]>>();
  for (const q of [...picked].sort((a, b) => a.pickedAt.localeCompare(b.pickedAt))) {
    const team = byTeam.get(q.teamId) ?? new Map<string, PickedQuestionView[]>();
    const key = q.scenario === "player" ? (q.playerId ?? "") : "";
    team.set(key, [...(team.get(key) ?? []), q]);
    byTeam.set(q.teamId, team);
  }
  return [...byTeam.entries()]
    .sort(([a], [b]) => teamRank(a) - teamRank(b))
    .map(([teamId, entries]) => ({
      teamId,
      entries: [...entries.entries()]
        .map(([key, questions]) => ({ ...(key && { playerId: key }), questions }))
        .sort((a, b) => slot(a.playerId) - slot(b.playerId)),
    }));
}

/** The words the text needs, in her language. */
export interface SummaryWords {
  title: string;
  team: (teamId: string) => string;
  player: (playerId: string) => string;
  /** "PR 指定" / "PR's pick". */
  prBadge: string;
  /** "球队通用问题" / "Team questions". */
  teamQuestions: string;
  /** "意图" / "Angle". */
  intent: string;
}

/**
 * The summary as clean text for a message to PR or a producer: a title, then each team, each player (PR's pick
 * marked) and their questions, numbered, each with its angle and the moment and score it was written at.
 */
export function summaryText(
  groups: SummaryGroup[],
  words: SummaryWords,
  locale: Locale,
  confirmedIds: string[] = [],
): string {
  const zh = locale === "zh";
  const lines = [words.title];
  for (const group of groups) {
    lines.push("", zh ? `【${words.team(group.teamId)}】` : `[${words.team(group.teamId)}]`);
    for (const entry of group.entries) {
      const name = entry.playerId ? words.player(entry.playerId) : words.teamQuestions;
      const pr = entry.playerId && confirmedIds.includes(entry.playerId);
      lines.push(pr ? (zh ? `${name}（${words.prBadge}）` : `${name} (${words.prBadge})`) : name);
      entry.questions.forEach((q, i) => {
        lines.push(`${i + 1}. ${q.question}`);
        if (q.intent) lines.push(`   ${words.intent}${zh ? "：" : ": "}${q.intent}`);
        const when = [momentLabel(q.snapshot, locale), scoreLabel(q.snapshot)].filter(Boolean).join(" · ");
        if (when) lines.push(`   ${when}`);
      });
    }
  }
  return lines.join("\n");
}

/**
 * The players she sends PR, as a message PR reads (in English, the league's language): the game, then each
 * team's players, the interviewed team first.
 */
export function prRequestText(
  game: { away: string; home: string },
  teams: { abbreviation: string; players: string[] }[],
): string {
  return [
    `Post-game interview request, ${game.away} @ ${game.home}:`,
    ...teams.filter((t) => t.players.length).map((t) => `${t.abbreviation}: ${t.players.join(", ")}`),
  ].join("\n");
}
