/**
 * What a notification says: Chinese where the brief has it structured (ESPN's transactions and injury list, with
 * Chinese names), else the outlet's English headline, always with who has it. Tapping it opens Today (the morning
 * brief) or the story on News. Pure, unit tested in tests/unit/push-payload.test.ts.
 */
import type { InjuryLine, StoryView } from "@/features/brief/api";
import { storyAnchor } from "@/features/brief/model";
import type { Piece } from "@/features/transactions/render";
import type { Locale } from "@/i18n/config";
import type { Breaking } from "./select";
import { dateTimeFormat } from "@/lib/intl";

/** What the service worker shows (src/features/pwa/service-worker.js reads these fields). */
export interface PushPayload {
  title: string;
  body: string;
  /** Opened on tap: a path on this site. */
  url: string;
  /** Notifications with the same tag replace each other: one morning brief, one per story. */
  tag: string;
}

const piecesText = (pieces: Piece[]) =>
  pieces.map((p) => ("text" in p ? p.text : "player" in p ? p.player.name : p.team.name)).join("");

function injuryText(line: InjuryLine, locale: Locale): string {
  const from = line.from ?? (locale === "zh" ? "未列入" : "Not listed");
  const to = line.to ?? (locale === "zh" ? "已移出名单" : "Off the list");
  const part = line.part ? (locale === "zh" ? `${line.part} · ` : `${line.part}: `) : "";
  return locale === "zh" ? `${line.team} · ${part}${from} → ${to}` : `${line.team} · ${part}${from} -> ${to}`;
}

/** One line for a story: the Chinese record when there is one, else the headline. */
function storyLine(s: StoryView, locale: Locale): string {
  if (locale === "zh" && s.structured) {
    return "pieces" in s.structured
      ? piecesText(s.structured.pieces)
      : `${s.structured.injury.player.name} ${injuryText(s.structured.injury, locale)}`;
  }
  return s.headline;
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

export const storyUrl = (locale: Locale, storyId: string) => `/${locale}/news#${storyAnchor(storyId)}`;

/** The morning brief: today's top stories, a line each, in one notification. */
export function morningPayload(stories: StoryView[], locale: Locale, date: string): PushPayload {
  const day = new Date(`${date}T12:00:00Z`);
  const when = dateTimeFormat(locale === "zh" ? "zh-CN" : "en-US", {
    month: locale === "zh" ? "long" : "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(day);
  return {
    title: locale === "zh" ? `今日简报 · ${when}` : `Your brief · ${when}`,
    body: stories.map((s) => `• ${clip(storyLine(s, locale), 90)}`).join("\n"),
    url: `/${locale}`,
    tag: `morning:${date}`,
  };
}

const MOVE_TITLE: Record<string, { en: string; zh: string }> = {
  trade: { en: "Official: trade", zh: "官方：交易" },
  signing: { en: "Official: signing", zh: "官方：签约" },
  extension: { en: "Official: extension", zh: "官方：续约" },
};

/** A breaking story, with who has it. */
export function breakingPayload(b: Pick<Breaking, "category">, s: StoryView, locale: Locale): PushPayload {
  const zh = locale === "zh";
  let title: string;
  let line = storyLine(s, locale);
  if (b.category === "moves") title = (MOVE_TITLE[s.topic] ?? MOVE_TITLE.signing)[locale];
  else if (b.category === "injuries") {
    const injury = s.structured && "injury" in s.structured ? s.structured.injury : undefined;
    const who = injury?.player.name ?? s.players[0]?.name;
    title = zh ? `伤病：${who ?? "伤病更新"}` : `Injury: ${who ?? "update"}`;
    if (injury) line = injuryText(injury, locale);
  } else title = zh ? `${s.credit} 报道` : `${s.credit} reports`;
  // The outlet with it; for a scoop, the title already says who.
  const source = b.category === "scoops" ? s.source.name : (s.credit ?? s.source.name);
  return {
    title,
    body: `${clip(line, 160)}\n${zh ? "来源：" : "Via "}${source}`,
    url: storyUrl(locale, s.id),
    tag: `story:${s.id}`,
  };
}

/** The test notification from the settings. */
export function testPayload(locale: Locale): PushPayload {
  return locale === "zh"
    ? { title: "推送已开启", body: "早间简报和突发新闻会这样出现。", url: "/zh", tag: "test" }
    : {
        title: "Notifications are on",
        body: "Your morning brief and breaking news will look like this.",
        url: "/en",
        tag: "test",
      };
}
