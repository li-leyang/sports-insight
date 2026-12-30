/**
 * A roster move as a pregame prep reads it: how sure it is, who broke it, and what each outlet wrote, ESPN's story
 * text included. ESPN's transactions list lags a day or more, so the reports count too, marked as reports. Pure,
 * unit tested in tests/unit/brief-moves.test.ts.
 */
import { moveLabel, type MoveLabel } from "./insiders";
import type { NewsItem, Story } from "./model";

export interface MoveSource {
  /** The outlet's id (sources.ts) and name. */
  source: string;
  outlet: string;
  title: string;
  url?: string;
  publishedAt: string;
  reporter?: string;
  /** What it says: ESPN's notes for a transaction, a free story's text, else the summary (a paywalled one's dek). */
  text?: string;
  transaction: boolean;
}

export interface MoveReport {
  id: string;
  topic: Story["topic"];
  label: MoveLabel;
  /** Who broke it, as the story credits it. */
  reporter?: string;
  firstAt: string;
  lastAt: string;
  players: string[];
  teams: string[];
  headline: string;
  /** Distinct outlets with it. */
  outlets: number;
  /** ESPN's record first, then the heaviest outlets, a few at most. */
  sources: MoveSource[];
}

/** Most sources a move passes on, and the most text from each. */
export const MOVE_SOURCES = 6;
const STORY_CHARS = 2_500;
const SUMMARY_CHARS = 1_200;

const clip = (text: string, max: number) => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
};

function textOf(item: NewsItem): string | undefined {
  if (item.kind === "transaction") {
    try {
      const notes = JSON.parse(item.body ?? "[]") as { note: string }[];
      return notes.map((n) => n.note).join(" ") || item.title;
    } catch {
      return item.title;
    }
  }
  if (item.body && !item.paywalled) return clip(item.body, STORY_CHARS);
  return item.summary ? clip(item.summary, SUMMARY_CHARS) : undefined;
}

/**
 * The move as a prep reads it. `weight` and `name` are a source's (sources.ts): ESPN's record leads, then the
 * outlet that broke it, then the heaviest outlets, one item each, earliest first.
 */
export function moveReport(
  story: Story & { itemRows: NewsItem[] },
  { weight, name }: { weight: (source: string) => number; name: (source: string) => string },
): MoveReport {
  const items = story.itemRows;
  const headline = items.find((i) => i.id === story.headlineId) ?? items[0];
  const broke = story.firstReporter ? items.find((i) => i.reporter === story.firstReporter) : undefined;
  const order = (i: NewsItem) =>
    (i.kind === "transaction" ? 1000 : 0) + (i === broke ? 100 : 0) + weight(i.source) * 10 + (i.body ? 1 : 0);
  const seen = new Set<string>();
  const chosen = [...items]
    .sort((a, b) => order(b) - order(a) || a.publishedAt.localeCompare(b.publishedAt))
    .filter((i) => {
      // One item an outlet, besides ESPN's record.
      const key = i.kind === "transaction" ? i.id : i.source;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MOVE_SOURCES)
    .sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
  return {
    id: story.id,
    topic: story.topic,
    label: moveLabel(story) ?? { kind: "official" },
    reporter: story.firstReporter,
    firstAt: story.firstAt,
    lastAt: story.lastAt,
    players: story.players,
    teams: story.teams,
    headline: headline?.title ?? "",
    outlets: story.outlets,
    sources: chosen.map((i) => ({
      source: i.source,
      outlet: name(i.source),
      title: i.title,
      url: i.url,
      publishedAt: i.publishedAt,
      reporter: i.reporter,
      text: textOf(i),
      transaction: i.kind === "transaction",
    })),
  };
}

const TOPIC_ORDER: Story["topic"][] = ["trade", "signing", "extension", "release"];
const LABEL_ORDER: MoveLabel["kind"][] = ["official", "insider", "reported", "rumor"];

/**
 * The moves worth a prep's time, most important first: trades before signings, the surer first, newest first. A
 * rumor nobody is credited with makes it only when several outlets have it.
 */
export function movesForPrep(moves: MoveReport[], max = 8): MoveReport[] {
  return moves
    .filter((m) => m.label.kind !== "rumor" || m.outlets >= 2)
    .sort(
      (a, b) =>
        TOPIC_ORDER.indexOf(a.topic) - TOPIC_ORDER.indexOf(b.topic) ||
        LABEL_ORDER.indexOf(a.label.kind) - LABEL_ORDER.indexOf(b.label.kind) ||
        b.firstAt.localeCompare(a.firstAt),
    )
    .slice(0, max);
}
