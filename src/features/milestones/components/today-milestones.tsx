import { ArrowRight, Trophy } from "lucide-react";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import type { Locale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import type { GameMilestones } from "../api";
import { describeItem } from "../describe";
import type { Item } from "../model";
import { describeContext, orderedItems } from "../view";
import { itemChip } from "./milestones-card";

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

const frame = "grid gap-1 rounded-xl bg-black/20 px-3 py-2";
/** Two lines on wider screens, one on phones, whatever the count: the strip's height never moves. */
const list = "grid h-6 grid-rows-1 gap-0 overflow-hidden sm:h-12 sm:grid-rows-2";

/**
 * The next game's milestones, in two lines (one on a phone) under the game on Today, with a link to all of them
 * on the Prep tab. The same height loaded, empty or not: it streams in after the strip.
 */
export function TodayMilestones({
  data,
  gameId,
  locale,
  t,
}: {
  data?: GameMilestones;
  gameId: string;
  locale: Locale;
  t: Translate;
}) {
  const rows = data && !data.notCounted ? orderedItems(data) : [];
  const top = rows
    .map((r, i) => ({ ...r, i }))
    .sort((a, b) => weight(a.item) - weight(b.item) || a.i - b.i)
    .slice(0, 2);
  const ctx = data && describeContext(data, locale, t);
  const empty = !data
    ? t("milestones.unavailable")
    : data.notCounted
      ? t(`milestones.notCounted.${data.notCounted}`)
      : t("milestones.todayNone");
  return (
    <div className={frame} aria-label={t("milestones.todayTitle")} role="group">
      <div className="flex h-5 items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 font-semibold tracking-wide text-white/55 uppercase">
          <Trophy className="size-3.5" aria-hidden />
          {t("milestones.todayTitle")}
        </span>
        {rows.length > 0 && (
          <Link
            href={`${localePath(locale, "/prep")}?game=${gameId}#milestones`}
            className="hover:text-court-200 flex shrink-0 items-center gap-1 font-medium text-court-300"
          >
            {t("milestones.todayMore", { n: rows.length })}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </div>
      <ul className={list}>
        {top.length === 0 && <li className="flex items-center truncate text-sm text-white/50">{empty}</li>}
        {top.map(({ item, player, basis }, i) => {
          const { chip, tone } = itemChip(item, t);
          const described = describeItem(item, basis.baseline, basis.fetchedAt, ctx!, player.injury);
          return (
            <li key={i} className={cn("flex min-w-0 items-center gap-2", i > 0 && "max-sm:hidden")}>
              <span className="min-w-0 flex-1 truncate text-sm text-white/85" title={described.basis.join(" · ")}>
                {described.text}
              </span>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                  tone === "good" ? "bg-mint-400/15 text-mint-400" : "bg-sky-400/12 text-sky-300",
                )}
              >
                {chip}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The same box while the numbers are read. */
export function TodayMilestonesSkeleton({ t }: { t: Translate }) {
  return (
    <div className={frame} aria-hidden>
      <span className="flex h-5 items-center gap-1.5 text-xs font-semibold tracking-wide text-white/55 uppercase">
        <Trophy className="size-3.5" />
        {t("milestones.todayTitle")}
      </span>
      <div className={list}>
        <Skeleton className="my-1 h-4 w-4/5" />
        <Skeleton className="my-1 h-4 w-3/5 max-sm:hidden" />
      </div>
    </div>
  );
}
