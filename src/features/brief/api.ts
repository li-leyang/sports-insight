/**
 * The Today brief as the page shows it: the stored rows (store.ts), ranked for the reader, in her language.
 * Reads only Supabase: the sources are read on a schedule (ingest.ts), never here.
 */
import "server-only";

import { connection } from "next/server";
import { cache } from "react";
import { getMyGames } from "@/features/calendar/my-games";
import { allTimePlayer } from "@/features/players/all-time";
import { notePieces } from "@/features/transactions/api";
import type { Piece } from "@/features/transactions/render";
import type { Locale } from "@/i18n/config";
import { injuryPartName, injuryStatusName, teamExtra, teamName } from "@/i18n/names";
import { playerEnName, playerName, playerZhName } from "@/i18n/player-names";
import { siteZhNames } from "@/i18n/site-zh-names";
import type { NameContext } from "@/i18n/zh-names";
import type { Game, Transaction } from "@/lib/nba/types";
import {
  type InjuryChange,
  type InjuryRow,
  type MediaEpisode,
  type NewsItem,
  type Performance,
  type Story,
} from "./model";
import { moveLabel, type MoveLabel } from "./insiders";
import { moveReport, movesForPrep, type MoveReport } from "./moves";
import { EMPTY_CARDS, mapCardText, type TradeCard, type TradeCardText } from "./trade-card";
import { rankForReader } from "./rank";
import { mediaSourceOf, sourceOf } from "./sources";
import { type ChangeKind, coveredForToday, lastReported, netChanges, orderInjuryTeams, STATUS_ORDER } from "./injuries";
import { readDigestState } from "./digest";
import { standouts } from "./standouts";
import { injuryHistoryStart, readBrief, readMoves, readTakes, type StoredBrief } from "./store";
import { groupTakes, linkAt } from "./takes/group";
import { formatTimestamp } from "./takes/schema";

const HOUR = 3_600_000;

/** How far back Today and the injury page look for injury changes. */
const CHANGE_WINDOW_HOURS = 48;

/** A team's short name by ESPN id: "Warriors", "勇士". */
const shortTeam = (id: string, locale: Locale) =>
  teamName({ id, name: id, shortName: teamExtra(id)?.enShort }, locale, true);

/** The stored brief, once per request. A failed read shows as empty, and says so in the log. */
const storedBrief = cache(async (): Promise<StoredBrief & { failed?: boolean }> => {
  // Per request, never prerendered: the rows and the windows below change by the minute.
  await connection();
  const now = Date.now();
  const iso = (hoursAgo: number) => new Date(now - hoursAgo * HOUR).toISOString();
  try {
    return await readBrief({
      stories: iso(48),
      changes: iso(CHANGE_WINDOW_HOURS),
      performances: iso(40),
      media: iso(7 * 24),
    });
  } catch (error) {
    console.error("Brief: reading the stored brief failed", error);
    return {
      stories: [],
      injuries: [],
      changes: [],
      performances: [],
      media: [],
      runs: {},
      tradeCards: EMPTY_CARDS,
      failed: true,
    };
  }
});

/** Teams in the games she covers in the next three days: their stories go up. */
const myTeamsSoon = cache(async (): Promise<Set<string>> => {
  await connection();
  return teamsPlayingSoon(await getMyGames().catch(() => []), Date.now());
});

/** The teams in `games` that tipped off in the last three hours or tip off in the next three days. */
export function teamsPlayingSoon(games: Pick<Game, "date" | "home" | "away">[], now: number): Set<string> {
  return new Set(
    games
      .filter((g) => {
        const at = new Date(g.date).getTime();
        return at > now - 3 * HOUR && at < now + 72 * HOUR;
      })
      .flatMap((g) => [g.home.team.id, g.away.team.id]),
  );
}

export interface SourceChip {
  name: string;
  url?: string;
  paywalled?: boolean;
}

interface Person {
  id: string;
  name: string;
}

export interface StoryView {
  id: string;
  topic: Story["topic"];
  /**
   * For a roster move: official, Shams's report, another named credit's ("per Marc Stein"), or a rumor nobody is
   * credited with (insiders.ts, moveLabel).
   */
  label?: MoveLabel;
  /** A fresh big trade's short take, written by Gemini (trade-card.ts): opinion, labeled as AI. */
  analysis?: {
    model: string;
    summary: string;
    grades: (TradeCardText["grades"][number] & { name: string })[];
    risk: string;
  };
  /** The heaviest source's headline, in its own English. */
  headline: string;
  /** In Chinese, the headline and a short summary, machine translated (translate.ts); none until translated. */
  zh?: { title: string; summary?: string; model: string };
  url?: string;
  source: SourceChip;
  /** Every outlet with it, the headline's first. */
  sources: SourceChip[];
  /** Who broke it, else the outlet that had it first. */
  credit?: string;
  /** In Chinese: what ESPN's transactions or injury list say, with Chinese names. */
  structured?: { pieces: Piece[] } | { injury: InjuryLine };
  players: Person[];
  /** For the reader's team boost: about a team in her games. */
  mine: boolean;
  lastAt: string;
}

export interface InjuryLine {
  player: Person;
  team: string;
  teamId: string;
  part?: string;
  from?: string;
  to?: string;
  /** ESPN's note, English only. */
  comment?: string;
  returnDate?: string;
}

const chip = (item: NewsItem, locale: Locale): SourceChip => {
  const s = sourceOf(item.source);
  return { name: (locale === "zh" ? s?.zh : s?.name) ?? item.source, url: item.url, paywalled: item.paywalled };
};

const person = (id: string, locale: Locale, fallback?: string): Person => ({
  id,
  name: playerName({ id, name: fallback ?? allTimePlayer(id)?.en ?? id }, locale),
});

/** A player's name in English, for the brief's lines: rosters through the all-time list, else ESPN's own spelling. */
const englishName = (id: string, fallback?: string) => fallback ?? allTimePlayer(id)?.en ?? id;

function injuryLine(
  c: Pick<InjuryChange, "playerId" | "teamId" | "name" | "from" | "to" | "injury" | "comment">,
  locale: Locale,
  returnDate?: string,
): InjuryLine {
  return {
    player: { id: c.playerId, name: playerName({ id: c.playerId, name: c.name }, locale) },
    team: shortTeam(c.teamId, locale),
    teamId: c.teamId,
    part: c.injury ? injuryPartName(c.injury, locale) : undefined,
    from: c.from ? injuryStatusName(c.from, locale) : undefined,
    to: c.to ? injuryStatusName(c.to, locale) : undefined,
    comment: locale === "en" ? c.comment : undefined,
    returnDate,
  };
}

/** The top `n` stories for her, highest first. */
export async function topStories(locale: Locale, n: number): Promise<StoryView[]> {
  const [brief, mine] = await Promise.all([storedBrief(), myTeamsSoon()]);
  const ranked = rankForReader(brief.stories, Date.now(), mine).slice(0, n);
  return Promise.all(ranked.map((s) => storyView(s, locale, mine, brief)));
}

function analysisOf(card: TradeCard | undefined, locale: Locale, about: NameContext): StoryView["analysis"] {
  if (!card) return undefined;
  // The Chinese card with the site's names for any the model left in English (cards written before the safety net).
  const text = locale === "zh" ? mapCardText(card.zh, (s) => siteZhNames(s, about)) : card.en;
  return {
    model: card.model,
    summary: text.summary,
    grades: text.grades.map((g) => ({ ...g, name: shortTeam(g.team, locale) })),
    risk: text.risk,
  };
}

/** A story as the brief shows it (and its notifications say it), in her language. */
export async function storyView(
  s: StoredBrief["stories"][number],
  locale: Locale,
  mine: Set<string>,
  brief: StoredBrief,
): Promise<StoryView> {
  const items = s.itemRows;
  const headline = items.find((i) => i.id === s.headlineId) ?? items[0];
  const seen = new Set<string>();
  const sources = [headline, ...items.filter((i) => i !== headline)].flatMap((i) => {
    if (seen.has(i.source)) return [];
    seen.add(i.source);
    return [chip(i, locale)];
  });
  let structured: StoryView["structured"];
  const txn = items.find((i) => i.kind === "transaction");
  const injury = items.filter((i) => i.kind === "injury").at(-1);
  if (locale === "zh" && txn?.body) {
    const notes = JSON.parse(txn.body) as Transaction[];
    structured = { pieces: await notePieces(notes, locale) };
  } else if (locale === "zh" && injury) {
    const change = brief.changes.find((c) => `injury:${c.playerId}:${c.at}` === injury.id);
    const row = brief.injuries.find((r) => r.playerId === injury.players[0]);
    if (change) structured = { injury: injuryLine(change, locale, row?.returnDate) };
  }
  const first = items[0];
  return {
    id: s.id,
    topic: s.topic,
    label: moveLabel(s),
    analysis: analysisOf(
      brief.tradeCards.cards.find((c) => c.storyId === s.id),
      locale,
      s,
    ),
    headline: headline.title,
    zh: locale === "zh" ? headline.zh : undefined,
    url: headline.url,
    source: chip(headline, locale),
    sources,
    // No credit: the first outlet, in her language.
    credit: s.firstReporter ?? (first && chip(first, locale).name),
    structured,
    players: s.players.slice(0, 3).map((id) => person(id, locale)),
    mine: s.teams.some((t) => mine.has(t)),
    lastAt: s.lastAt,
  };
}

/** Changes Today shows; the rest are on the injury page. */
const TODAY_CHANGES = 6;

export type ChangeLine = InjuryLine & { at: string; kind: ChangeKind };

export interface InjuryView {
  /** The changes Today shows, the ones that matter most to her first. */
  changes: ChangeLine[];
  /** How many changes the window has in all. */
  changeCount: number;
  /** Her covered games of today and the next one: who is listed for each team. */
  games: { gameId: string; date: string; teams: { id: string; name: string; rows: InjuryLine[] }[] }[];
  /** How many players ESPN lists, for the link to the whole list. */
  listed: number;
  /** When the change history starts, when that is inside the window: "changes since ..." instead of none. */
  historySince?: string;
}

const statusRank = (status: string) => {
  const i = STATUS_ORDER.indexOf(status);
  return i === -1 ? STATUS_ORDER.length : i;
};

const listedOrder = (a: InjuryRow, b: InjuryRow) =>
  statusRank(a.status) - statusRank(b.status) ||
  (allTimePlayer(b.playerId)?.fame ?? 0) - (allTimePlayer(a.playerId)?.fame ?? 0);

/** Every change of the window, netted per player (injuries.ts), as lines. */
const windowChanges = cache(async (): Promise<(InjuryChange & { kind: ChangeKind })[]> => {
  const brief = await storedBrief();
  const since = Date.now() - CHANGE_WINDOW_HOURS * HOUR;
  return netChanges(brief.changes.filter((c) => new Date(c.at).getTime() >= since));
});

/** When the change history starts, if inside the window (it starts with the first read of ESPN's list). */
const historySince = cache(async (): Promise<string | undefined> => {
  const first = await injuryHistoryStart().catch(() => undefined);
  if (!first) return new Date().toISOString();
  return Date.now() - new Date(first).getTime() < CHANGE_WINDOW_HOURS * HOUR ? first : undefined;
});

/**
 * Today's injuries, focused: who is listed for both teams of her covered games (today's and the next), and the
 * league's changes of the last two days, her games' teams and stars first.
 */
export async function injuries(locale: Locale, tz: string): Promise<InjuryView> {
  const [brief, mine, mineGames, changes, since] = await Promise.all([
    storedBrief(),
    myTeamsSoon(),
    getMyGames().catch(() => [] as Game[]),
    windowChanges(),
    historySince(),
  ]);
  const covered = coveredForToday(mineGames, Date.now(), tz);
  const coveredTeams = new Set(covered.flatMap((g) => [g.home.team.id, g.away.team.id]));
  const weight = (c: InjuryChange) =>
    (coveredTeams.has(c.teamId) ? 200 : 0) + (mine.has(c.teamId) ? 50 : 0) + (allTimePlayer(c.playerId)?.fame ?? 0);
  const shown = [...changes]
    .sort((a, b) => weight(b) - weight(a) || b.at.localeCompare(a.at))
    .slice(0, TODAY_CHANGES)
    .map((c) => ({ ...injuryLine(c, locale), at: c.at, kind: c.kind }));
  const byTeam = new Map<string, InjuryRow[]>();
  for (const r of brief.injuries) byTeam.set(r.teamId, [...(byTeam.get(r.teamId) ?? []), r]);
  const games = covered.map((g) => ({
    gameId: g.id,
    date: g.date,
    teams: [g.away.team.id, g.home.team.id].map((id) => ({
      id,
      name: shortTeam(id, locale),
      rows: [...(byTeam.get(id) ?? [])]
        .sort(listedOrder)
        .map((r) => injuryLine({ ...r, from: undefined, to: r.status }, locale, r.returnDate)),
    })),
  }));
  return { changes: shown, changeCount: changes.length, games, listed: brief.injuries.length, historySince: since };
}

/** The window's changes for the injury page, newest first, with when the history starts. */
export async function injuryChangeList(locale: Locale): Promise<{ changes: ChangeLine[]; historySince?: string }> {
  const [changes, since] = await Promise.all([windowChanges(), historySince()]);
  return { changes: changes.map((c) => ({ ...injuryLine(c, locale), at: c.at, kind: c.kind })), historySince: since };
}

export interface InjuryTeam {
  id: string;
  name: string;
  rows: InjuryLine[];
  /** When ESPN last updated one of its entries (ISO), if it says. */
  updatedAt?: string;
}

/**
 * ESPN's whole injury list as last read, team by team, most serious first within each: the teams in her games of
 * the next three days first, then the most recently updated, so the top of the list is what changed.
 */
export async function fullInjuryList(locale: Locale): Promise<InjuryTeam[]> {
  const [brief, mine] = await Promise.all([storedBrief(), myTeamsSoon()]);
  return injuryTeams(brief.injuries, mine, locale);
}

function injuryTeams(injuries: InjuryRow[], mine: ReadonlySet<string>, locale: Locale): InjuryTeam[] {
  const byTeam = new Map<string, InjuryRow[]>();
  for (const r of injuries) byTeam.set(r.teamId, [...(byTeam.get(r.teamId) ?? []), r]);
  const teams = [...byTeam].map(([id, rows]) => ({
    id,
    name: shortTeam(id, locale),
    rows: [...rows]
      .sort((a, b) => statusRank(a.status) - statusRank(b.status) || a.name.localeCompare(b.name))
      .map((r) => injuryLine({ ...r, from: undefined, to: r.status }, locale, r.returnDate)),
    updatedAt: lastReported(rows),
  }));
  return orderInjuryTeams(teams, mine, locale === "zh" ? "zh-CN" : "en");
}

export interface StandoutView extends Performance {
  player: Person;
  team: string;
  opponent: string;
}

/** Last night's best lines: the most recent slate's (games of the last 30 hours). */
export async function lastNight(locale: Locale, n: number): Promise<StandoutView[]> {
  const brief = await storedBrief();
  const now = Date.now();
  const recent = brief.performances.filter((p) => now - new Date(p.playedAt).getTime() < 30 * HOUR);
  return standouts(recent, n).map((p) => ({
    ...p,
    player: person(p.playerId, locale, englishName(p.playerId)),
    team: shortTeam(p.teamId, locale),
    opponent: shortTeam(p.opponentId, locale),
  }));
}

export interface EpisodeView extends MediaEpisode {
  show: string;
  home: string;
  hosts: string[];
}

/** New episodes, the heaviest shows' first among the last few days', one per show. */
export async function newEpisodes(n: number, onePerShow = true): Promise<EpisodeView[]> {
  const brief = await storedBrief();
  const now = Date.now();
  const seen = new Set<string>();
  return brief.media
    .flatMap((m) => {
      const source = mediaSourceOf(m.source);
      return source ? [{ m, source }] : [];
    })
    .map((x) => ({ ...x, rank: x.source.weight * 0.5 ** ((now - new Date(x.m.publishedAt).getTime()) / (36 * HOUR)) }))
    .sort((a, b) => b.rank - a.rank)
    .filter(({ source }) => {
      if (!onePerShow) return true;
      if (seen.has(source.name)) return false;
      seen.add(source.name);
      return true;
    })
    .slice(0, n)
    .map(({ m, source }) => ({ ...m, show: source.name, home: source.home, hosts: source.hosts }));
}

/** X's NBA trends as last read, with the players and teams they name. */
export async function xTrends(locale: Locale) {
  const brief = await storedBrief();
  const x = brief.xTrends;
  if (!x) return undefined;
  return {
    updatedAt: x.updatedAt,
    items: x.items.map((i) => ({
      ...i,
      people: i.players
        .slice(0, 2)
        .map((id) => ({ id, name: playerZhName(id) && locale === "zh" ? playerZhName(id)! : englishName(id) })),
      teamNames: i.teams.slice(0, 2).map((id) => ({ id, name: shortTeam(id, locale) })),
    })),
  };
}

/** When a section's sources were last all read well (ISO), and whether a later run failed. */
export interface RunStamp {
  at: string;
  failed: boolean;
}

/**
 * A job's stamp: its last run where every source was read, so a run that failed (some source down) shows as
 * failed with the age of the last good one, instead of passing its partial data off as fresh.
 */
function runStamp(run?: { finishedAt?: string; lastSuccessAt?: string }): RunStamp | undefined {
  const at = run?.lastSuccessAt ?? run?.finishedAt;
  if (!at) return undefined;
  const failed = !run?.lastSuccessAt || Date.parse(run.finishedAt ?? at) > Date.parse(run.lastSuccessAt);
  return { at, failed };
}

export interface TakeView {
  key: string;
  /** Who said it, or the show when the audio didn't make that clear. */
  person: string;
  show: string;
  showHome?: string;
  episodeTitle: string;
  /** The episode at the take's moment. */
  url: string;
  /** "12:34". */
  time: string;
  publishedAt: string;
  /** In her language: Chinese (names kept in English) or English. */
  summary: string;
  /** The speaker's own words, heard again at that moment. */
  quote?: string;
  players: Person[];
  teams: { id: string; name: string }[];
}

export interface CommentatorsView {
  groups: { person: string; featured: boolean; takes: TakeView[] }[];
  /** The model that wrote the newest digest shown, and when (they are AI-generated). */
  model?: string;
  generatedAt?: string;
  /** When the newest episode shown came out: the stamp says when the job last looked, and this what it found. */
  latestEpisodeAt?: string;
}

/**
 * The commentators' latest takes, grouped by who said them: of episodes from the last `days`, about `player` or
 * `team` when given. Empty when reading fails (logged).
 */
export async function commentators(
  locale: Locale,
  {
    days,
    people,
    perPerson,
    player,
    team,
  }: { days: number; people: number; perPerson: number; player?: string; team?: string },
): Promise<CommentatorsView> {
  await connection();
  const since = new Date(Date.now() - days * 24 * HOUR).toISOString();
  const digests = await readTakes({ since, player, team, max: 60 }).catch((error) => {
    console.error("Brief: reading the takes failed", error);
    return [];
  });
  const showName = (id: string) => mediaSourceOf(id)?.name ?? id;
  const groups = groupTakes(
    // On a player's or team's page, only the takes about them.
    digests.map((d) => ({
      ...d,
      takes: d.takes.filter((t) => (!player || t.players.includes(player)) && (!team || t.teams.includes(team))),
    })),
    showName,
    { people, perPerson },
  );
  const shown = groups.flatMap((g) => g.takes.map((t) => t.digest));
  const newest = [...shown].sort((a, b) => (b.generatedAt ?? "").localeCompare(a.generatedAt ?? ""))[0];
  const latestEpisodeAt = shown
    .map((d) => d.publishedAt)
    .sort()
    .at(-1);
  return {
    groups: groups.map((g) => ({
      person: g.person,
      featured: g.featured,
      takes: g.takes.map(({ digest, take }) => ({
        key: `${digest.episodeId}:${take.at}`,
        person: g.person,
        show: showName(digest.source),
        showHome: mediaSourceOf(digest.source)?.home,
        episodeTitle: digest.title,
        url: linkAt(digest.url, take.at),
        time: formatTimestamp(take.at),
        publishedAt: digest.publishedAt,
        // Digests written before the glossary (or a name the model left in English) get the site's names here.
        summary: locale === "zh" ? siteZhNames(take.zh, take) : take.en,
        quote: take.quote,
        players: take.players.slice(0, 3).map((id) => person(id, locale, playerEnName(id))),
        teams: take.teams.slice(0, 2).map((id) => ({ id, name: shortTeam(id, locale) })),
      })),
    })),
    model: newest?.model,
    generatedAt: newest?.generatedAt,
    latestEpisodeAt,
  };
}

export interface DigestView {
  /** When it was written, and by which model. */
  at: string;
  model: string;
  bullets: { storyId: string; text: string }[];
}

/**
 * 今日要点's digest as the news job last wrote it (digest.ts), in her language, without bullets about stories the
 * brief no longer has. Undefined until one is written.
 */
export async function newsDigest(locale: Locale): Promise<DigestView | undefined> {
  const brief = await storedBrief();
  const d = readDigestState(brief.digestState).digest;
  if (!d) return undefined;
  const live = new Map(brief.stories.map((s) => [s.id, s]));
  const bullets = d.bullets.flatMap((b) => {
    const story = live.get(b.storyId);
    if (!story) return [];
    return [{ storyId: b.storyId, text: locale === "zh" ? siteZhNames(b.zh, story) : b.en }];
  });
  return bullets.length ? { at: d.at, model: d.model, bullets } : undefined;
}

/** When each part was last brought up to date. */
export async function updatedTimes() {
  const brief = await storedBrief();
  return {
    /** When the latest news run finished, for the refresh control (it decides whether to run again). */
    news: brief.runs.news?.finishedAt ?? brief.runs.news?.lastSuccessAt,
    newsStamp: runStamp(brief.runs.news),
    mediaStamp: runStamp(brief.runs.media),
    takesStamp: runStamp(brief.runs.takes),
    running: Boolean(brief.runs.news?.startedAt && !brief.runs.news?.finishedAt),
    failed: brief.failed,
  };
}

export type { MoveReport } from "./moves";

/**
 * Trades and signings about any of `teams` since then, reported or official, most important first, with what each
 * outlet wrote: a pregame prep's recent moves (ESPN's transactions list lags; these don't). Empty when the brief
 * isn't set up.
 */
export async function recentMoves(teams: string[], since: string): Promise<MoveReport[]> {
  const stories = await readMoves(teams, since);
  const outlets = { weight: (id: string) => sourceOf(id)?.weight ?? 1, name: (id: string) => sourceOf(id)?.name ?? id };
  return movesForPrep(stories.map((s) => moveReport(s, outlets)));
}
