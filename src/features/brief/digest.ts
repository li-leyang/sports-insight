/**
 * 今日要点's digest: 3 to 5 bullets at the top of the top stories, each one story in a sentence a journalist can
 * use (who, what, why it matters), in Chinese and in English from the same request. The news job writes it
 * (digest-job.ts) from the top stories, only when they or their headlines change, and stores it in brief_state
 * ("news-digest"), so a page view never asks the model. Every bullet is checked: the site's Chinese names, its
 * length, and every number in it must be in its story's own text; a bullet that fails is dropped.
 * Pure (no model, no database), unit tested in tests/unit/brief-digest.test.ts.
 */
import type { NewsItem, Story } from "./model";
import { rankForReader } from "./rank";
import { hasWord, type NameEntry } from "./translate";

/** The stories the digest is written from: the top of the page, without a reader's own boost. */
const DIGEST_STORIES = 5;
/** Fewer good bullets than this and the old digest stays. */
export const MIN_BULLETS = 2;
const MAX_BULLETS = 5;
/** Between requests: the top stories move all day, the digest needn't follow every move. */
export const DIGEST_GAP_MS = 60 * 60_000;
/** A digest this old is written again on any change in the top stories. */
const STALE_MS = 6 * 3_600_000;
/** The page's stories: those that moved in the last two days. */
const STORY_MS = 48 * 3_600_000;

/** A story the digest is written from, with what it may say. */
export interface DigestEntry {
  storyId: string;
  headlineId: string;
  /** Its items' headlines and deks, the headline's first: the facts a bullet may use. */
  texts: { title: string; summary?: string; zhTitle?: string; zhSummary?: string }[];
  names: NameEntry[];
}

export interface DigestBullet {
  storyId: string;
  zh: string;
  en: string;
}

/** What brief_state "news-digest" holds. */
export interface DigestState {
  /** The digest shown: when it was written, by which model, from which stories. */
  digest?: { at: string; model: string; bullets: DigestBullet[]; from: { storyId: string; headlineId: string }[] };
  lastCallAt?: string;
  /** Out of quota until then. */
  retryAt?: string;
}

const iso = (x: unknown) => (typeof x === "string" && !Number.isNaN(Date.parse(x)) ? x : undefined);
const str = (x: unknown) => (typeof x === "string" ? x : undefined);

export function readDigestState(value: unknown): DigestState {
  const v = (value ?? {}) as Record<string, unknown>;
  const d = v.digest as Record<string, unknown> | undefined;
  const bullets = Array.isArray(d?.bullets)
    ? d.bullets.flatMap((b: Record<string, unknown>) =>
        str(b?.storyId) && str(b?.zh) && str(b?.en) ? [{ storyId: b.storyId, zh: b.zh, en: b.en } as DigestBullet] : [],
      )
    : [];
  const from = Array.isArray(d?.from)
    ? d.from.flatMap((f: Record<string, unknown>) =>
        str(f?.storyId) && str(f?.headlineId) ? [{ storyId: String(f.storyId), headlineId: String(f.headlineId) }] : [],
      )
    : [];
  const at = iso(d?.at);
  return {
    digest: at && bullets.length ? { at, model: str(d?.model) ?? "", bullets, from } : undefined,
    lastCallAt: iso(v.lastCallAt),
    retryAt: iso(v.retryAt),
  };
}

type Ranked = Pick<
  Story,
  "id" | "score" | "teams" | "lastAt" | "topic" | "outlets" | "firstReporter" | "firstAt" | "headlineId"
> & { itemRows: NewsItem[] };

/** The stories to write it from: the page's first, without a reader's boost, each with its texts. */
export function digestStories<T extends Ranked>(stories: T[], now: number): T[] {
  const shown = stories.filter((s) => now - Date.parse(s.lastAt) < STORY_MS);
  return rankForReader(shown, now, new Set()).slice(0, DIGEST_STORIES);
}

/**
 * Whether to write it again: none yet, or the top stories changed meaningfully since: two of them new or with a
 * new headline, or a new first story, or any change once it is six hours old. At most once an hour, never while
 * out of quota.
 */
export function isDigestDue(top: { storyId: string; headlineId: string }[], state: DigestState, now: number): boolean {
  if (top.length < MIN_BULLETS) return false;
  if (state.retryAt && now < Date.parse(state.retryAt)) return false;
  if (state.lastCallAt && now - Date.parse(state.lastCallAt) < DIGEST_GAP_MS) return false;
  const d = state.digest;
  if (!d) return true;
  const was = new Map(d.from.map((f) => [f.storyId, f.headlineId]));
  const changed = top.filter((s) => was.get(s.storyId) !== s.headlineId).length;
  if (changed >= 2 || was.get(top[0].storyId) !== top[0].headlineId) return true;
  return changed > 0 && now - Date.parse(d.at) >= STALE_MS;
}

export const DIGEST_SYSTEM = `You brief a Chinese NBA journalist on today's top stories.
You get up to five stories, most important first, each with its outlets' headlines and deks (teasers).
Pick the 3 to 5 that matter most, in the order given, one bullet each:
- zh: one sentence in Simplified Chinese, at most 60 characters, in the concise style of mainland sports media: who, what happened, then why it matters or what comes next, from the text (a rotation hole, a matchup, a trade market, a status still to be decided). A report is a report: "据报道" when the headline says "Sources" or "Report".
- en: the same sentence in English, at most 30 words.
Use only facts in that story's text. Every number you write must be in its text; leave a number out rather than work one out. No quotes, no opinions.
Name every player and team exactly as the glossary gives them (the short form alone is fine). Anyone not in the glossary keeps their full English name (never make up a Chinese one).
Answer with each bullet's story key.`;

/** The request: the glossary, then the stories with their keys. */
export function digestPrompt(entries: DigestEntry[]): string {
  const glossary = new Map<string, NameEntry>();
  for (const e of entries) for (const n of e.names) glossary.set(n.en, n);
  const lines = [...glossary.values()].map(
    (n) => `- ${n.en} = ${n.zh}${n.zhShort !== n.zh ? ` (alone: ${n.enShort} = ${n.zhShort})` : ""}`,
  );
  const stories = entries.map((e, i) => ({
    key: String(i + 1),
    items: e.texts.map((x) => ({ headline: x.title, ...(x.summary ? { dek: x.summary.slice(0, 500) } : {}) })),
  }));
  return [
    lines.length ? `Glossary:\n${lines.join("\n")}` : "Glossary: (none)",
    `Stories:\n${JSON.stringify(stories, null, 1)}`,
  ].join("\n\n");
}

export const DIGEST_SCHEMA = {
  type: "object",
  properties: {
    bullets: {
      type: "array",
      items: {
        type: "object",
        properties: { story: { type: "string" }, zh: { type: "string" }, en: { type: "string" } },
        required: ["story", "zh", "en"],
      },
    },
  },
  required: ["bullets"],
} as const;

const CHINESE = /[\u4e00-\u9fff]/;
const MAX_ZH = 90;
const MAX_EN = 260;

/** Names with digits in them, which aren't numbers a bullet could get wrong. */
const NAMED_NUMBERS = /76ers|76人/gi;

/** The numbers in a text, as written: "131-113" has 131 and 113, "$62.5M" 62.5, "第3节" 3; not the 76ers'. */
export function numbersIn(text: string): string[] {
  return [
    ...text
      .replace(NAMED_NUMBERS, "")
      .replaceAll(",", "")
      .matchAll(/\d+(?:\.\d+)?/g),
  ].map((m) => String(Number(m[0])));
}

/**
 * The bullets that pass, in the answer's order, one per story at most: each about a story it was given, in
 * Chinese and short enough, every number in it found in that story's texts, and a player or team the English
 * names called what the site calls them in the Chinese. `fixNames` puts the site's Chinese names in for those the model
 * left in English (src/i18n/zh-names.ts), before the checks.
 */
export function readDigest(
  raw: unknown,
  entries: DigestEntry[],
  fixNames: (zh: string, index: number) => string = (zh) => zh,
): DigestBullet[] {
  const list = (raw as { bullets?: unknown })?.bullets;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: DigestBullet[] = [];
  for (const a of list) {
    if (!a || typeof a !== "object") continue;
    const { story, zh: rawZh, en: rawEn } = a as Record<string, unknown>;
    const entry = entries[Number(story) - 1];
    const zh = typeof rawZh === "string" && entry ? fixNames(rawZh.trim(), Number(story) - 1) : "";
    const en = typeof rawEn === "string" ? rawEn.trim() : "";
    if (!entry || seen.has(entry.storyId)) continue;
    if (!zh || !CHINESE.test(zh) || zh.length > MAX_ZH || !en || en.length > MAX_EN) continue;
    const source = new Set(
      entry.texts.flatMap((x) => numbersIn([x.title, x.summary, x.zhTitle, x.zhSummary].filter(Boolean).join(" "))),
    );
    if (![...numbersIn(zh), ...numbersIn(en)].every((n) => source.has(n))) continue;
    if (!entry.names.every((n) => !hasWord(en, n.enShort) || zh.includes(n.zhShort) || zh.includes(n.zh))) continue;
    seen.add(entry.storyId);
    out.push({ storyId: entry.storyId, zh, en });
    if (out.length === MAX_BULLETS) break;
  }
  return out;
}
