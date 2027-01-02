"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CardHeader } from "@/components/ui/card";
import { FoldBody, FoldButton, FoldSummary } from "@/components/ui/fold";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { useScoreboard } from "../live-scores";
import type { ScoreRow } from "../scoreboard";

/**
 * The league's games on the reader's day, away above home, tip-off in their own time. While a game is on or
 * due, scores are checked every 20 seconds (when the page is in view), so they move without a reload.
 */
export function ScoreboardList({
  initial,
  fetchedAt: initialAt,
  heading,
  compact = false,
  unread: unreadOnServer = false,
}: {
  initial: ScoreRow[];
  /** When ESPN's scoreboard was read on the server. */
  fetchedAt?: string;
  /** The server couldn't read it: the card says so and the browser asks until it can. */
  unread?: boolean;
  /** The card's title, with the stamp of the latest read beside it. */
  heading?: { title: string; icon: ReactNode };
  compact?: boolean;
}) {
  const { locale, t } = useI18n();
  const { rows, fetchedAt, live, unread } = useScoreboard(initial, initialAt, locale, undefined, unreadOnServer);
  // Scores move every few seconds while games are on; a finished slate doesn't change.
  const cadence = live ? "live" : rows.some((r) => r.state === "pre") ? "minutes" : "hours";
  // Folded (Today), the stamp folds away with the body, so a folded card is one height.
  const header = heading && (
    <CardHeader
      title={heading.title}
      icon={heading.icon}
      stamp={
        fetchedAt && (
          // In Today's narrow rail from laptops up, always under the title: its first, longer wording ("12月30日更新")
          // and the one after hydration ("刚刚更新") would land on different lines and move the scores.
          <FoldBody secondary className={compact ? "lg:basis-full" : undefined}>
            <FreshnessStamp at={fetchedAt} cadence={cadence} source={t("sources.espn")} />
          </FoldBody>
        )
      }
      action={<FoldButton />}
    />
  );

  if (rows.length === 0)
    return (
      <>
        {header}
        <FoldSummary>{t(unread ? "today.scoresUnread" : "today.noGamesToday")}</FoldSummary>
        <FoldBody>
          <p className="py-6 text-center text-white/45">{t(unread ? "today.scoresUnread" : "today.noGamesToday")}</p>
        </FoldBody>
      </>
    );
  const allOver = rows.every((r) => r.state === "post");
  const on = rows.filter((r) => r.state === "in").length;
  return (
    <>
      {header}
      {/* Folded (Today), how many games and how many on. */}
      <FoldSummary>
        {[
          t("fold.games", { n: rows.length }),
          on ? t("fold.gamesOn", { n: on }) : allOver ? t("today.allFinal") : undefined,
        ]
          .filter(Boolean)
          .join(" · ")}
      </FoldSummary>
      <FoldBody className="grid gap-3">
        {allOver && <p className="text-sm text-white/55">{t("today.allFinal")}</p>}
        {/* Compact: one column, for a narrow rail; it still splits in two on tablets, where the rail is wide. */}
        <ul className={cn("grid gap-2", compact ? "sm:max-lg:grid-cols-2" : "sm:grid-cols-2")}>
          {rows.map((g) => (
            <li
              key={g.id}
              className={cn("flex items-center rounded-2xl bg-white/[0.04] p-3", compact ? "gap-2" : "gap-3")}
            >
              <div className="grid min-w-0 flex-1 gap-2">
                {g.sides.map((s) => (
                  <Link key={s.id} href={s.href} className="flex min-w-0 items-center gap-2 hover:text-court-300">
                    <span
                      className={cn(
                        // One width for both, so the team names line up ("Home" is wider than "Away").
                        locale === "zh" ? "w-8" : "w-11",
                        "shrink-0 rounded-full py-0.5 text-center text-[11px] font-medium",
                        s.role === "home" ? "bg-court-500/15 text-court-300" : "bg-white/[0.06] text-white/50",
                      )}
                    >
                      {t(s.role === "home" ? "today.homeShort" : "today.awayShort")}
                    </span>
                    <TeamLogo src={s.logo} name={s.name} size={26} />
                    <span className="flex-1 truncate font-medium">{s.name}</span>
                    {s.score !== undefined && (
                      <span className={cn("font-bold tabular", g.state === "post" && !s.winner && "text-white/50")}>
                        {s.score}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
              <div
                className={cn(
                  "grid shrink-0 justify-items-end gap-1 text-right",
                  // One width in every game, so the scores line up; in the rail a narrower one, so the names have room.
                  compact ? "w-18 text-xs" : "w-22 text-sm",
                )}
              >
                <span
                  className={cn(
                    "whitespace-nowrap",
                    g.state === "in" ? "flex items-center gap-1.5 font-semibold text-rose-400" : "text-white/55",
                  )}
                >
                  {g.state === "in" && <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-rose-400" />}
                  {g.status}
                </span>
                {g.clock && <span className="font-semibold text-rose-400 tabular">{g.clock}</span>}
                {g.zone && (
                  <span className="max-w-full truncate text-xs text-white/40" title={g.zone.offset}>
                    {g.zone.name}
                  </span>
                )}
                {g.neutralCity && (
                  <span className="max-w-full truncate text-xs text-gold-400" title={t("games.neutral")}>
                    {g.neutralCity}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </FoldBody>
    </>
  );
}
