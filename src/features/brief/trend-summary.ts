/**
 * What happened behind each trend on the hot lists (src/features/trending/digest.ts), in one or two sentences in
 * Chinese and English, written by the news job (trend-job.ts) from the site's own sources only: the stories and
 * their items (ESPN news, the outlets' headlines with their Chinese translations, the injury list's changes,
 * ESPN's transactions) and the box scores of the last day and a half. A trend nothing explains is not sent: the
 * page says the reason is unclear instead of guessing. Summaries are stored with the digest and written again only
 * when a trend is new or what explains it changed. Pure (no model, no database), unit tested in
 * tests/unit/brief-trend-summary.test.ts.
 */
import { familiesOf, type GroundEvent, topicOf, type TrendTopic } from "@/features/trending/digest";
import type { BoxScore, Game } from "@/lib/nba/types";
import type { NewsItem, Story, Topic } from "./model";
import type { NameEntry } from "./translate";

/** The free tier's cheapest model, then its own-quota fallback, as for the Chinese headlines. */
export const SUMMARY_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"] as const;
/** The trends that get a summary: the page's first ten and the first ten behind "show more". */
export const SUMMARIZE_FIRST = 20;
/** Trends a request: all of them at once, almost always. */
export const BATCH_SIZE = 20;
/** Between requests while one of the first trends waits: every scheduled run (15 minutes) at most. */
export const TOP_GAP_MS = 14 * 60_000;
/** Between requests when only trends behind "show more" wait. */
export const REST_GAP_MS = 60 * 60_000;
/** Most requests a day (Pacific, as the quota): well inside the free tier, which the post-game tool needs. */
export const DAILY_CALLS = 40;
/** A trend the model got wrong this often, with the same facts, goes without a summary. */
export const MAX_TRIES = 2;

const HOUR = 3_600_000;
/** Stories that moved in the last two days, and games that ended in the last day and a half, explain trends. */
const STORY_MS = 48 * HOUR;
const GAME_MS = 36 * HOUR;
const GAME_LENGTH = 2.5 * HOUR;

export interface GroundNames {
  player: (id: string) => string | undefined;
  /** "Warriors". */
  team: (id: string) => string | undefined;
}

/** What the site's sources say, as lines for the model: an event, with its facts. */
export interface Grounded extends GroundEvent {
  facts: string[];
}

const TOPIC: Record<Topic, TrendTopic> = {
  trade: "trade",
  signing: "move",
  release: "move",
  extension: "move",
  injury: "injury",
  suspension: "controversy",
  offcourt: "controversy",
  game: "game",
  other: "other",
};

const day = (iso: string) => iso.slice(0, 10);
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** An item as a line: when, the headline, its dek, and its Chinese translation when there is one. */
function itemLine(i: NewsItem): string {
  const parts = [`${day(i.publishedAt)} ${i.source}: ${i.title}`];
  if (i.summary) parts.push(clip(i.summary.replace(/\s+/g, " "), 320));
  if (i.zh) parts.push(`中文: ${i.zh.title}${i.zh.summary ? ` ${i.zh.summary}` : ""}`);
  return parts.join(" | ");
}

/** A player's line in a box score: "Cooper Flagg (Mavericks): 39 pts, 11 reb, 10 ast, 13-29 FG, 3-8 3PT, 38 min". */
function boxLine(p: BoxScore["teams"][number]["players"][number], team: string): string {
  return `${p.name} (${team}): ${p.pts} pts, ${p.reb} reb, ${p.ast} ast, ${p.stl} stl, ${p.blk} blk, ${p.fgm}-${p.fga} FG, ${p.tpm}-${p.tpa} 3PT, ${Math.round(p.min)} min`;
}

/**
 * The events the trends may be about: each story of the last two days (a story about a game is the game), and
 * each game of the last day and a half with its final score and best lines. Most important players first.
 */
export function groundEvents(
  stories: (Story & { itemRows: NewsItem[] })[],
  games: Game[],
  boxes: BoxScore[],
  names: GroundNames,
  now: number,
): Grounded[] {
  const events = new Map<string, Grounded>();
  // Stories first, then the games: a story about a game is the game, with the story's players first (it knows who
  // mattered better than the scoring list does) and the final score first.
  const add = (e: Grounded) => {
    const had = events.get(e.id);
    if (!had) return void events.set(e.id, e);
    const union = (a: string[], b: string[]) => [...new Set([...a, ...b])];
    events.set(e.id, {
      ...had,
      topic: "game",
      players: union(had.players, e.players),
      teams: union(had.teams, e.teams),
      at: Math.max(had.at, e.at),
      weight: Math.max(had.weight, e.weight),
      facts: union(e.facts, had.facts),
    });
  };

  const boxOf = new Map(boxes.map((b) => [b.gameId, b]));
  for (const s of stories) {
    if (now - Date.parse(s.lastAt) > STORY_MS) continue;
    const headline = s.itemRows.find((i) => i.id === s.headlineId);
    // The headline, then the latest items from other outlets: what it is now, not only how it began.
    const others = s.itemRows
      .filter((i) => i.id !== s.headlineId && i.source !== headline?.source)
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .filter((i, k, all) => all.findIndex((o) => o.source === i.source) === k)
      .slice(0, 3);
    const facts = [headline, ...others].flatMap((i) => (i ? [itemLine(i)] : []));
    const played = s.gameId ? boxOf.get(s.gameId) : undefined;
    // The brief's "other" is anything not a move, an injury or a game: its headline says more ("trade grades").
    const topic = TOPIC[s.topic] === "other" && headline ? topicOf(headline.title) : TOPIC[s.topic];
    add({
      id: s.gameId && played ? `game:${s.gameId}` : `story:${s.id}`,
      topic,
      players: s.players,
      teams: s.teams,
      at: Date.parse(s.lastAt),
      weight: s.score,
      facts,
    });
  }
  for (const g of games) {
    const start = Date.parse(g.date);
    if (g.state !== "post" || now - (start + GAME_LENGTH) > GAME_MS) continue;
    const box = boxOf.get(g.id);
    const [winner, loser] = g.home.winner ? [g.home, g.away] : [g.away, g.home];
    const team = (id: string) => names.team(id) ?? id;
    const facts = [
      `${day(g.date)} final: ${team(winner.team.id)} ${winner.score ?? "?"}, ${team(loser.team.id)} ${loser.score ?? "?"}${g.home.team.id === winner.team.id ? " (at home)" : " (on the road)"}`,
    ];
    const lines = (box?.teams ?? [])
      .flatMap((t) => t.players.map((p) => ({ p, team: team(t.id) })))
      .sort((a, b) => b.p.pts - a.p.pts);
    for (const { p, team: name } of lines.slice(0, 6)) facts.push(boxLine(p, name));
    const best = lines[0]?.p.pts ?? 0;
    add({
      id: `game:${g.id}`,
      topic: "game",
      players: lines.filter((l) => l.p.pts >= 15).map((l) => l.p.id),
      teams: [g.away.team.id, g.home.team.id],
      at: start + GAME_LENGTH,
      weight: 10 + (best >= 40 ? 8 : best >= 30 ? 4 : 0),
      facts,
    });
  }

  return [...events.values()];
}

/**
 * What explains a trend grounded in `anchor`: that event in full, then the first line of up to three other events
 * of its family, heaviest first (the grades of a trade, the buyout talk after it).
 */
export function factsFor(anchor: string, events: Grounded[]): string[] {
  const family = familiesOf(events);
  const lead = events.find((e) => e.id === anchor);
  if (!lead) return [];
  const others = events
    .filter((e) => e.id !== anchor && family.get(e.id) === family.get(anchor))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .map((e) => e.facts[0]);
  return [...lead.facts, ...others];
}

/** A trend as the model sees it: what the lists say, and what the site's sources say happened. */
export interface TrendFacts {
  id: string;
  /** The lead entry's title, and a few others' (the original words, unverified). */
  term: string;
  also: string[];
  facts: string[];
  /** The site's names for everyone in it. */
  names: NameEntry[];
}

/** A stored summary, and the facts it was written from (as their hash). */
interface StoredSummary {
  hash: string;
  zh?: string;
  en?: string;
  /** The model said the facts don't explain the trend. */
  unclear?: boolean;
  model: string;
  at: string;
}

/** What the job remembers between runs, stored with the digest. */
export interface SummaryMemo {
  summaries: Record<string, StoredSummary>;
  /** Wrong answers, per trend, for the facts they were given. */
  tries: Record<string, { hash: string; n: number }>;
  lastCallAt?: string;
  /** Out of quota until then. */
  retryAt?: string;
  /** Requests on a Pacific day ("2026-12-30"). */
  calls?: { day: string; n: number };
}

export function readMemo(value: unknown): SummaryMemo {
  const v = (value ?? {}) as Partial<SummaryMemo>;
  const iso = (x: unknown) => (typeof x === "string" && !Number.isNaN(Date.parse(x)) ? x : undefined);
  const record = <T>(x: unknown, ok: (y: unknown) => y is T): Record<string, T> =>
    x && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([, y]) => ok(y))) : {};
  const isSummary = (y: unknown): y is StoredSummary =>
    !!y && typeof y === "object" && typeof (y as StoredSummary).hash === "string";
  const isTry = (y: unknown): y is { hash: string; n: number } =>
    !!y && typeof y === "object" && typeof (y as { n: unknown }).n === "number";
  const calls = v.calls && typeof v.calls.day === "string" && typeof v.calls.n === "number" ? v.calls : undefined;
  return {
    summaries: record(v.summaries, isSummary),
    tries: record(v.tries, isTry),
    lastCallAt: iso(v.lastCallAt),
    retryAt: iso(v.retryAt),
    calls,
  };
}

/** A short fingerprint of the facts (FNV-1a): new facts, a new summary. */
export function hashFacts(facts: string[]): string {
  let h = 0x811c9dc5;
  for (const ch of facts.join("\n")) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** The trends to write now, in the page's order: new, or explained by different facts, and not failed twice. */
export function pendingTrends(trends: TrendFacts[], memo: SummaryMemo): TrendFacts[] {
  return trends.filter((t) => {
    const hash = hashFacts(t.facts);
    if (memo.summaries[t.id]?.hash === hash) return false;
    const tried = memo.tries[t.id];
    return !(tried && tried.hash === hash && tried.n >= MAX_TRIES);
  });
}

/**
 * Whether to ask now: something waits, the quota isn't out, the day's requests aren't used up, and the last request
 * is old enough: a run's gap when one of the page's first trends waits, an hour when only the rest do.
 */
export function isDue(
  pending: { top: number; total: number },
  memo: SummaryMemo,
  now: number,
  pacificDay: string,
): boolean {
  if (pending.total === 0) return false;
  if (memo.retryAt && now < Date.parse(memo.retryAt)) return false;
  if (memo.calls?.day === pacificDay && memo.calls.n >= DAILY_CALLS) return false;
  const since = memo.lastCallAt ? now - Date.parse(memo.lastCallAt) : Infinity;
  return since >= (pending.top > 0 ? TOP_GAP_MS : REST_GAP_MS);
}

export const SUMMARY_SYSTEM = `You explain why NBA topics are trending, for a Chinese sports journalist.
For each trend you get the words on the hot lists (Hupu threads, Douyin or Bilibili searches, X trends: unverified, often just a name) and facts from the site's own sources: news headlines with their summaries and Chinese translations, injury list changes, transactions, box scores.
Write what happened, from the facts only:
- zh: one or two short sentences in Simplified Chinese (at most 70 characters), in the concise style of mainland sports media.
- en: the same in English, one or two short sentences (at most 220 characters).
Use only what the facts say. Every number you write must appear in the facts. Never take a number, a quote or a claim from the hot-list words alone. Keep the facts' hedges: a report is "据报道" / "reportedly", not an announcement.
Name every player and team exactly as the glossary gives them; anyone not in the glossary keeps their full English name (never make up a Chinese one).
If the facts don't say why this trend is hot (they are about something else), answer unclear: true with zh and en "".
Answer with every trend's key.`;

/** The request: the glossary of everyone in the batch, then each trend with a short key. */
export function summaryPrompt(batch: TrendFacts[]): string {
  const glossary = new Map<string, NameEntry>();
  for (const t of batch) for (const n of t.names) glossary.set(n.en, n);
  const lines = [...glossary.values()].map(
    (n) => `- ${n.en} = ${n.zh}${n.zhShort !== n.zh ? ` (alone: ${n.enShort} = ${n.zhShort})` : ""}`,
  );
  const trends = batch.map((t, i) => ({
    key: String(i + 1),
    trending: t.term,
    ...(t.also.length ? { alsoTrending: t.also } : {}),
    facts: t.facts,
  }));
  return [
    lines.length ? `Glossary:\n${lines.join("\n")}` : "Glossary: (none)",
    `Trends:\n${JSON.stringify(trends, null, 1)}`,
  ].join("\n\n");
}

export const SUMMARY_SCHEMA = {
  type: "object",
  properties: {
    trends: {
      type: "array",
      items: {
        type: "object",
        properties: {
          key: { type: "string" },
          unclear: { type: "boolean" },
          zh: { type: "string" },
          en: { type: "string" },
        },
        required: ["key", "unclear", "zh", "en"],
      },
    },
  },
  required: ["trends"],
} as const;

const CHINESE = /[\u4e00-\u9fff]/;
const MAX_ZH = 90;
const MAX_EN = 280;

/** Lowercase without accents: "Dončić" -> "doncic". */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const hasWord = (text: string, word: string) => {
  const w = fold(word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${w}($|[^a-z0-9])`).test(fold(text));
};

/** The numbers in a text, as written without thousands separators: "13,152" -> 13152, "1.78" stays. */
export function numbersIn(text: string): string[] {
  return [...text.replace(/(\d),(?=\d{3}\b)/g, "$1").matchAll(/\d+(?:\.\d+)?/g)].map((m) => m[0]);
}

/** Sentences: Chinese ones end in 。！？, English ones in . ! ? before a space or the end. */
const sentences = (text: string, zh: boolean) =>
  (zh ? text.split(/[。！？!?]/) : text.split(/(?<=[.!?])\s+/)).filter((s) => s.trim()).length;

/**
 * Why a summary can't be shown, or undefined when it can: Chinese in the Chinese, one or two sentences of a few
 * dozen characters, every number found in the facts, and every name as the site writes it (when the English names
 * someone in the glossary, the Chinese uses the site's name or its short form, never another transliteration; and
 * the Chinese never leaves a glossary name in English).
 */
export function problemOf(zh: string, en: string, trend: TrendFacts): string | undefined {
  if (!zh || !CHINESE.test(zh)) return "no Chinese";
  if (!en || CHINESE.test(en)) return "no English";
  if (zh.length > MAX_ZH || en.length > MAX_EN) return "too long";
  if (sentences(zh, true) > 2 || sentences(en, false) > 2) return "more than two sentences";
  const known = new Set(numbersIn(trend.facts.join("\n")));
  const unknown = [...numbersIn(zh), ...numbersIn(en)].find((n) => !known.has(n));
  if (unknown) return `number ${unknown} not in the facts`;
  for (const n of trend.names) {
    if (n.zh !== n.en && hasWord(zh, n.en)) return `${n.en} left in English`;
    if (hasWord(en, n.enShort) && !zh.includes(n.zhShort) && !zh.includes(n.zh)) return `${n.en} not as ${n.zh}`;
  }
  return undefined;
}

export type SummaryAnswer = { zh: string; en: string } | { unclear: true };

/**
 * The batch's answers that pass the checks, by trend id, and the ids of those that don't. `fixNames` puts the site's
 * Chinese names in for those the model left in English (src/i18n/zh-names.ts), before the checks.
 */
export function readSummaries(
  raw: unknown,
  batch: TrendFacts[],
  fixNames: (zh: string, index: number) => string = (zh) => zh,
): { ok: Map<string, SummaryAnswer>; bad: string[] } {
  const answers = new Map<string, { unclear?: unknown; zh?: unknown; en?: unknown }>();
  const list = (raw as { trends?: unknown })?.trends;
  if (Array.isArray(list))
    for (const a of list) if (a && typeof a === "object" && "key" in a) answers.set(String(a.key), a);
  const ok = new Map<string, SummaryAnswer>();
  const bad: string[] = [];
  batch.forEach((trend, i) => {
    const a = answers.get(String(i + 1));
    if (!a) return void bad.push(trend.id);
    if (a.unclear === true) return void ok.set(trend.id, { unclear: true });
    const zh = typeof a.zh === "string" ? fixNames(a.zh.trim(), i) : "";
    const en = typeof a.en === "string" ? a.en.trim() : "";
    if (problemOf(zh, en, trend)) return void bad.push(trend.id);
    ok.set(trend.id, { zh, en });
  });
  return { ok, bad };
}

/**
 * The memo after a run: the new summaries (with the facts they were written from), the failures of trends still
 * there, the request counted, and summaries of trends gone from the lists for a day dropped.
 */
export function nextMemo(
  memo: SummaryMemo,
  run: {
    now: string;
    pacificDay: string;
    asked: boolean;
    written: { trend: TrendFacts; answer: SummaryAnswer; model: string }[];
    bad: TrendFacts[];
    retryAt?: string;
    current: string[];
  },
): SummaryMemo {
  const summaries = { ...memo.summaries };
  for (const { trend, answer, model } of run.written)
    summaries[trend.id] = { hash: hashFacts(trend.facts), ...answer, model, at: run.now };
  const current = new Set(run.current);
  const keepUntil = Date.parse(run.now) - 24 * HOUR;
  for (const [id, s] of Object.entries(summaries))
    if (!current.has(id) && Date.parse(s.at) < keepUntil) delete summaries[id];
  const tries: SummaryMemo["tries"] = {};
  for (const [id, t] of Object.entries(memo.tries)) if (current.has(id)) tries[id] = t;
  for (const trend of run.bad) {
    const hash = hashFacts(trend.facts);
    const before = tries[trend.id];
    tries[trend.id] = { hash, n: before?.hash === hash ? before.n + 1 : 1 };
  }
  const calls = memo.calls?.day === run.pacificDay ? memo.calls.n : 0;
  return {
    summaries,
    tries,
    lastCallAt: run.asked ? run.now : memo.lastCallAt,
    retryAt: run.retryAt,
    calls: { day: run.pacificDay, n: calls + (run.asked ? 1 : 0) },
  };
}
