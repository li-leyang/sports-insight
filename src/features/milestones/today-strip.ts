/**
 * What Today's milestone strip shows for the next game, worked out on the server from the game's milestones
 * (./api.ts) and sent ready to show: its two lines, described in the reader's language, and how many there are
 * in all. A few hundred bytes, instead of both rosters' baselines.
 */
import type { Locale } from "@/i18n/config";
import type { Translate } from "@/i18n/translator";
import type { GameMilestones } from "./api";
import { itemChip } from "./components/milestones-card";
import { describeItem } from "./describe";
import type { Item } from "./model";
import { describeContext, orderedItems } from "./view";

export interface TodayStrip {
  /** The first two, in the order the strip shows them. */
  rows: { text: string; basis: string; chip: string; likely: boolean }[];
  /** All of them, on the Prep tab. */
  total: number;
  /** What the strip says with nothing to list: none in reach, or why none are counted. */
  empty: string;
}

/** What the strip shows first: all-time ranks, then round numbers (points first), highs and streaks; likely first. */
function weight(item: Item): number {
  const kind =
    item.kind === "rank"
      ? 0
      : item.kind === "threshold"
        ? item.stat === "pts"
          ? 1
          : 2
        : item.kind === "high"
          ? item.scope === "career"
            ? 2.5
            : 4
          : 3;
  return kind - (item.reach === "likely" ? 0.5 : 0);
}

/** The strip for a game, its times (when ESPN was read) in the reader's `timeZone`. */
export function todayStrip(data: GameMilestones, locale: Locale, t: Translate, timeZone: string): TodayStrip {
  const rows = data.notCounted ? [] : orderedItems(data);
  const ctx = describeContext(data, locale, t, timeZone);
  const top = rows
    .map((r, i) => ({ ...r, i }))
    .sort((a, b) => weight(a.item) - weight(b.item) || a.i - b.i)
    .slice(0, 2);
  return {
    rows: top.map(({ item, player, basis }) => {
      const { chip, tone } = itemChip(item, t);
      const described = describeItem(item, basis.baseline, basis.fetchedAt, ctx, player.injury);
      return { text: described.text, basis: described.basis.join(" · "), chip, likely: tone === "good" };
    }),
    total: rows.length,
    empty: data.notCounted ? t(`milestones.notCounted.${data.notCounted}`) : t("milestones.todayNone"),
  };
}
