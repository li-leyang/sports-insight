/**
 * News in Chinese: each story's headline item gets a Chinese title and a one or two sentence Chinese summary,
 * machine translated once and stored with the item (supabase/migrations/0022_news_translations.sql). The news job
 * translates in batches (translate-job.ts): many items a request, on the free tier's cheapest model, at most one
 * request every half hour unless a full batch is waiting, so the quota goes to the post-game tool and the preps.
 * Pure (no model, no database), unit tested in tests/unit/brief-translate.test.ts.
 */
import type { ItemTranslation, NewsItem, Story } from "./model";
import { rankForReader } from "./rank";

/** The free tier's cheapest model, then its own-quota fallback. */
export const TRANSLATE_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"] as const;
/** Items a request: enough to spend little quota, few enough that one bad answer costs little. */
export const BATCH_SIZE = 20;
/** Requests a run, so a run after a quiet spell (or the first one) catches up in a few runs. */
export const BATCHES_PER_RUN = 2;
/** Between requests, unless a full batch is waiting: new items wait at most this long. */
export const CALL_GAP_MS = 30 * 60_000;
/** An item the model got wrong this often is left in English. */
export const MAX_TRIES = 2;
/** The stories the page shows: those that moved in the last two days. */
const STORY_MS = 48 * 3_600_000;

/** ESPN's injury rows and transactions are shown in Chinese from their data already (api.ts, structured). */
const SHOWN_IN_CHINESE: readonly NewsItem["kind"][] = ["transaction", "injury"];

/** A player or team the item is about, with the site's Chinese name (src/i18n/names.ts, player-names.ts). */
export interface NameEntry {
  en: string;
  zh: string;
  /** How a headline names them alone: "Curry" / "库里", "Warriors" / "勇士". */
  enShort: string;
  zhShort: string;
}

/** What the job remembers between runs (brief_state "news-zh"). */
export interface TranslateState {
  lastCallAt?: string;
  /** Out of quota until then. */
  retryAt?: string;
  /** Items the model got wrong, and how often. */
  tries: Record<string, number>;
}

export function readTranslateState(value: unknown): TranslateState {
  const v = (value ?? {}) as Partial<TranslateState>;
  const iso = (x: unknown) => (typeof x === "string" && !Number.isNaN(Date.parse(x)) ? x : undefined);
  const tries =
    v.tries && typeof v.tries === "object"
      ? Object.fromEntries(Object.entries(v.tries).filter(([, n]) => typeof n === "number"))
      : {};
  return { lastCallAt: iso(v.lastCallAt), retryAt: iso(v.retryAt), tries };
}

/**
 * The headline items still to translate, the stories the reader sees first first: the page's order (rank.ts),
 * without her own boost, which differs per reader.
 */
export function pendingItems(
  stories: (Pick<
    Story,
    "score" | "teams" | "lastAt" | "topic" | "outlets" | "firstReporter" | "firstAt" | "headlineId"
  > & {
    itemRows: NewsItem[];
  })[],
  now: number,
  state: TranslateState,
): NewsItem[] {
  const shown = stories.filter((s) => now - Date.parse(s.lastAt) < STORY_MS);
  const seen = new Set<string>();
  return rankForReader(shown, now, new Set()).flatMap((s) => {
    const item = s.itemRows.find((i) => i.id === s.headlineId);
    if (!item || item.zh || seen.has(item.id) || SHOWN_IN_CHINESE.includes(item.kind)) return [];
    if ((state.tries[item.id] ?? 0) >= MAX_TRIES) return [];
    seen.add(item.id);
    return [item];
  });
}

/** Whether to ask the model now, with `pending` items waiting. */
export function isDue(pending: number, state: TranslateState, now: number): boolean {
  if (pending === 0) return false;
  if (state.retryAt && now < Date.parse(state.retryAt)) return false;
  if (pending >= BATCH_SIZE) return true;
  return !state.lastCallAt || now - Date.parse(state.lastCallAt) >= CALL_GAP_MS;
}

/** This run's requests: the most important items first, `BATCH_SIZE` a request, `BATCHES_PER_RUN` at most. */
export function batchesOf<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < Math.min(items.length, BATCH_SIZE * BATCHES_PER_RUN); i += BATCH_SIZE)
    out.push(items.slice(i, i + BATCH_SIZE));
  return out;
}

export interface BatchEntry {
  item: Pick<NewsItem, "id" | "title" | "summary">;
  names: NameEntry[];
}

export const TRANSLATE_SYSTEM = `You translate NBA news headlines for a Chinese sports journalist.
For each item you get its English headline and, when there is one, its dek (the outlet's one-paragraph teaser).
Write, in Simplified Chinese, in the concise style of mainland sports media:
- title: the headline, translated faithfully. Keep its meaning, its hedges ("reportedly", "could") and its numbers; add nothing. A headline ending in "Sources" or "Report" is a report, not an announcement: start the Chinese with "据报道，" or "消息人士：".
- summary: one or two short sentences (at most 80 Chinese characters) on what the item says beyond the headline, from the dek only. Use "" when there is no dek or it adds nothing.
Name every player and team exactly as the glossary gives them; a headline may use the short form. Anyone not in the glossary keeps their full English name (never make up a Chinese one).
Never invent facts, quotes or numbers that the headline and dek don't have.
Answer with every item's key.`;

/** The request: the glossary of everyone the batch names, then the items, each with a short key. */
export function translatePrompt(batch: BatchEntry[]): string {
  const glossary = new Map<string, NameEntry>();
  for (const { names } of batch) for (const n of names) glossary.set(n.en, n);
  const lines = [...glossary.values()].map(
    (n) => `- ${n.en} = ${n.zh}${n.zhShort !== n.zh ? ` (alone: ${n.enShort} = ${n.zhShort})` : ""}`,
  );
  const items = batch.map((b, i) => ({
    key: String(i + 1),
    headline: b.item.title,
    ...(b.item.summary ? { dek: b.item.summary.slice(0, 600) } : {}),
  }));
  return [
    lines.length ? `Glossary:\n${lines.join("\n")}` : "Glossary: (none)",
    `Items:\n${JSON.stringify(items, null, 1)}`,
  ].join("\n\n");
}

export const TRANSLATE_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: { key: { type: "string" }, title: { type: "string" }, summary: { type: "string" } },
        required: ["key", "title", "summary"],
      },
    },
  },
  required: ["items"],
} as const;

const CHINESE = /[\u4e00-\u9fff]/;
const MAX_TITLE = 120;
const MAX_SUMMARY = 200;

/** Lowercase without accents, for finding a name in a headline: "Dončić" -> "doncic". */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Whether `text` has `word` as a whole word. */
export const hasWord = (text: string, word: string) => {
  const w = fold(word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${w}($|[^a-z0-9])`).test(fold(text));
};

/**
 * The batch's translations that pass the checks, by item id, and the ids of those that don't. A translation
 * fails without Chinese, too long, or when the English headline names someone in the glossary and the Chinese
 * one uses neither the site's name nor its short form (another transliteration: "柯瑞" for 库里). `fixNames`
 * puts the site's Chinese names in for those the model left in English (src/i18n/zh-names.ts), before the checks.
 */
export function readTranslations(
  raw: unknown,
  batch: BatchEntry[],
  fixNames: (zh: string, index: number) => string = (zh) => zh,
): { ok: Map<string, Omit<ItemTranslation, "model">>; bad: string[] } {
  const answers = new Map<string, { title?: unknown; summary?: unknown }>();
  const list = (raw as { items?: unknown })?.items;
  if (Array.isArray(list))
    for (const a of list) if (a && typeof a === "object" && "key" in a) answers.set(String(a.key), a);
  const ok = new Map<string, Omit<ItemTranslation, "model">>();
  const bad: string[] = [];
  batch.forEach(({ item, names }, i) => {
    const a = answers.get(String(i + 1));
    const title = typeof a?.title === "string" ? fixNames(a.title.trim(), i) : "";
    const summary = typeof a?.summary === "string" ? fixNames(a.summary.trim(), i) : "";
    const named = names.every(
      (n) => !hasWord(item.title, n.enShort) || title.includes(n.zhShort) || title.includes(n.zh),
    );
    if (!title || !CHINESE.test(title) || title.length > MAX_TITLE || summary.length > MAX_SUMMARY || !named) {
      bad.push(item.id);
      return;
    }
    ok.set(item.id, { title, ...(summary && CHINESE.test(summary) ? { summary } : {}) });
  });
  return { ok, bad };
}

/** The state after a run: when it asked, and the failures of items still waiting (the others are dropped). */
export function nextState(
  state: TranslateState,
  { asked, bad, pending, retryAt }: { asked?: string; bad: string[]; pending: string[]; retryAt?: string },
): TranslateState {
  const waiting = new Set(pending);
  const tries: Record<string, number> = {};
  for (const [id, n] of Object.entries(state.tries)) if (waiting.has(id)) tries[id] = n;
  for (const id of bad) tries[id] = (tries[id] ?? 0) + 1;
  return { lastCallAt: asked ?? state.lastCallAt, retryAt, tries };
}

/** A name's short form: a player's last name (not "Jr."), "斯蒂芬·库里" -> "库里". */
export function shortName(en: string, zh: string): Pick<NameEntry, "enShort" | "zhShort"> {
  const words = en.split(/\s+/).filter((w) => !/^(jr|sr|ii|iii|iv|v)\.?$/i.test(w));
  return { enShort: words.at(-1) ?? en, zhShort: zh.split("·").at(-1) || zh };
}
