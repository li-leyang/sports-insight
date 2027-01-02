/**
 * A short take on a fresh big trade, for Today: what moved, a grade for each team with why, and the core risk,
 * written once by Gemini (on its free tier, one request a trade) from the outlets' own words and the site's
 * contracts. Opinion, and labeled so. Pure, unit tested in tests/unit/brief-trade-card.test.ts; the news job
 * writes it (trade-card-job.ts).
 */
import { z } from "zod";
import { moveLabel } from "./insiders";
import type { NewsItem, Story } from "./model";
import { STAR_FAME } from "./rank";

export interface TradeCardText {
  /** What moved, in a sentence: players, picks, cash. */
  summary: string;
  /** Each team's grade (A+ to F) with a line of why: its motive and what it gets. */
  grades: { team: string; grade: string; reason: string }[];
  /** The core risk, in a sentence. */
  risk: string;
}

export interface TradeCard {
  storyId: string;
  /** The model that wrote it, as the API names it. */
  model: string;
  /** ISO. */
  at: string;
  zh: TradeCardText;
  en: TradeCardText;
}

/** What the news job keeps in brief_state "trade-cards": the latest cards, and failed tries per story. */
export interface TradeCards {
  cards: TradeCard[];
  failed: Record<string, number>;
}

export const EMPTY_CARDS: TradeCards = { cards: [], failed: {} };
/** Cards kept: a trade deadline's worth. */
const KEEP = 24;
/** Tries per trade before giving up on it (a bad answer, not the quota, which waits for the next run). */
export const MAX_TRIES = 2;
/** A trade gets a card in its first day. */
const FRESH_MS = 24 * 3_600_000;

/**
 * The trade to write a card for now, if any: the newest fresh trade that Shams reported or ESPN lists, about a
 * star or in at least three outlets, without a card yet. One a run, so a run stays short and the free quota lasts.
 */
export function tradeToCard<T extends Story>(
  stories: T[],
  cards: TradeCards,
  fame: (playerId: string) => number,
  now: number,
): T | undefined {
  const done = new Set(cards.cards.map((c) => c.storyId));
  return stories
    .filter((s) => {
      if (s.topic !== "trade" || done.has(s.id) || (cards.failed[s.id] ?? 0) >= MAX_TRIES) return false;
      if (now - new Date(s.firstAt).getTime() > FRESH_MS) return false;
      const label = moveLabel(s)?.kind;
      if (label !== "official" && label !== "insider") return false;
      return s.players.slice(0, 3).some((p) => fame(p) >= STAR_FAME) || s.outlets >= 3;
    })
    .sort((a, b) => b.firstAt.localeCompare(a.firstAt))[0];
}

export const TRADE_CARD_SYSTEM = `你是资深 NBA 交易分析师。根据用户给出的报道原文和本站数据，为一笔刚发生的交易写一张简短的速评卡，中文和英文各一份，内容一致。
规则：
- 只用给出的材料。报道原文和本站数据里没有的事实（球员、选秀权年份和保护、现金、金额），不要写；需要提到时写"待确认"（英文写 "to be confirmed"）。不要用你记忆里的球员名单或合同。
- summary：一句话说清各方送出和得到什么（事实）。还没官方完成时，写明是谁报道的（例如"据 Shams Charania 报道"）。
- grades：每支球队一项，team 用给出的球队 ESPN 编号；grade 是 A+ 到 F 的字母等级；reason 一句话，说这支球队的动机和得失（观点），可以引用给出的合同、薪资和工资帽线。
- risk：一句话，这笔交易最大的风险（观点）。
- 中文自然口语，不用套话；不用破折号。英文简洁。每句不超过 60 个汉字或 30 个英文单词。
- 中文稿里的球员和球队一律用给出的中文名；没有中文名的保留英文全名，不要自己音译。记者名保留英文。`;

const text = {
  type: "object",
  properties: {
    summary: { type: "string" },
    grades: {
      type: "array",
      items: {
        type: "object",
        properties: { team: { type: "string" }, grade: { type: "string" }, reason: { type: "string" } },
        required: ["team", "grade", "reason"],
      },
    },
    risk: { type: "string" },
  },
  required: ["summary", "grades", "risk"],
};
export const TRADE_CARD_SCHEMA = {
  type: "object",
  properties: { zh: text, en: text },
  required: ["zh", "en"],
};

export interface CardTeam {
  id: string;
  en: string;
  zh: string;
  /** Payroll this season against the lines, as a line of text ("$212,000,000, over the first apron"). */
  payroll?: string;
}

export interface CardPlayer {
  name: string;
  /** The site's Chinese name, when it has one. */
  zh?: string;
  /** "$54,126,450 this season; 2027-28 $58,456,566 (player option)". */
  contract?: string;
  /** "27 games, 25.2 pts, 11.4 reb". */
  season?: string;
}

const clip = (s: string, max: number) => {
  const flat = s.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
};

/** The user message: the trade's status, teams, players with contracts, the cap lines and the outlets' words. */
export function tradeCardPrompt(
  story: Story & { itemRows: NewsItem[] },
  teams: CardTeam[],
  players: CardPlayer[],
  capLines: string | undefined,
  outlet: (source: string) => string,
): string {
  const label = moveLabel(story);
  const status =
    label?.kind === "official"
      ? "官方：ESPN 交易记录已列出，或球队已官宣"
      : `${story.firstReporter} 报道，尚待官方确认（ESPN 首席 NBA 内幕记者，视为已达成）`;
  const items = [...story.itemRows]
    .filter((i) => i.summary || i.body || i.kind === "transaction")
    .sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))
    .slice(0, 8);
  return [
    `# 交易状态\n${status}`,
    `# 球队（ESPN 编号：英文名 / 中文名；本赛季薪资，本站数据）`,
    ...teams.map((t) => `- ${t.id}：${t.en} / ${t.zh}${t.payroll ? `；${t.payroll}` : ""}`),
    capLines ? `# 本赛季工资帽线（本站数据）\n${capLines}` : "",
    `# 涉及球员（英文名 / 中文名；本站合同和本赛季数据）`,
    ...players.map(
      (p) =>
        `- ${p.name}${p.zh ? ` / ${p.zh}` : ""}${p.contract ? `；合同：${p.contract}` : ""}${p.season ? `；${p.season}` : ""}`,
    ),
    `# 报道原文（按时间）`,
    ...items.map(
      (i) =>
        `- ${outlet(i.source)}（${i.publishedAt.slice(0, 10)}${i.reporter ? `，${i.reporter}` : ""}）${i.title}：${clip(
          i.kind === "transaction" ? i.title : (i.body ?? i.summary ?? ""),
          i.body ? 2_000 : 900,
        )}`,
    ),
  ]
    .filter(Boolean)
    .join("\n");
}

const cardText = z.object({
  summary: z.string().min(1).max(400),
  grades: z
    .array(
      z.object({
        team: z.string(),
        grade: z
          .string()
          .trim()
          .regex(/^[A-DF][+-]?$/),
        reason: z.string().min(1).max(300),
      }),
    )
    .min(2)
    .max(4),
  risk: z.string().min(1).max(400),
});

/** The model's answer as a card, or undefined when it doesn't fit: each team in the trade graded once. */
export function parseTradeCard(json: unknown, teams: string[]): Pick<TradeCard, "zh" | "en"> | undefined {
  const parsed = z.object({ zh: cardText, en: cardText }).safeParse(json);
  if (!parsed.success) return undefined;
  const fits = (t: TradeCardText) =>
    t.grades.every((g) => teams.includes(g.team)) && new Set(t.grades.map((g) => g.team)).size === t.grades.length;
  if (!fits(parsed.data.zh) || !fits(parsed.data.en)) return undefined;
  const dash = (t: TradeCardText): TradeCardText => ({
    summary: t.summary.replaceAll("\u2014", ", "),
    grades: t.grades.map((g) => ({ ...g, reason: g.reason.replaceAll("\u2014", ", ") })),
    risk: t.risk.replaceAll("\u2014", ", "),
  });
  return { zh: dash(parsed.data.zh), en: dash(parsed.data.en) };
}

/** The card's text with `f` applied to each sentence: the site's Chinese names, for one. */
export function mapCardText(t: TradeCardText, f: (s: string) => string): TradeCardText {
  return { summary: f(t.summary), grades: t.grades.map((g) => ({ ...g, reason: f(g.reason) })), risk: f(t.risk) };
}

/** The stored cards with a new one (or a failed try) recorded. */
export function withCard(cards: TradeCards, card: TradeCard): TradeCards {
  const rest = cards.cards.filter((c) => c.storyId !== card.storyId);
  const failed = { ...cards.failed };
  delete failed[card.storyId];
  return { cards: [card, ...rest].slice(0, KEEP), failed };
}

export function withFailure(cards: TradeCards, storyId: string): TradeCards {
  const failed = Object.fromEntries(Object.entries(cards.failed).slice(-KEEP));
  return { cards: cards.cards, failed: { ...failed, [storyId]: (failed[storyId] ?? 0) + 1 } };
}

/** The stored value, read defensively: a card that doesn't parse is dropped. */
export function readTradeCards(value: unknown): TradeCards {
  const card = z.object({
    storyId: z.string(),
    model: z.string(),
    at: z.string(),
    zh: cardText,
    en: cardText,
  });
  const parsed = z
    .object({ cards: z.array(z.unknown()).default([]), failed: z.record(z.string(), z.number()).default({}) })
    .safeParse(value);
  if (!parsed.success) return EMPTY_CARDS;
  return {
    cards: parsed.data.cards.flatMap((c) => {
      const ok = card.safeParse(c);
      return ok.success ? [ok.data] : [];
    }),
    failed: parsed.data.failed,
  };
}
