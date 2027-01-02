"use client";

import { ArrowRight, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/i18n/client";
import { localePath } from "@/i18n/paths";
import { cn } from "@/lib/cn";
import type { TodayStrip } from "../today-strip";

/**
 * How long the strip shows its skeleton before it says the numbers are still being read. Warm, they come in well
 * under a second; cold, they are both rosters' careers and game logs from ESPN, seconds or, on a slow day, more.
 */
const LATE_MS = 8_000;

type State = { kind: "reading" | "late" | "failed" } | { kind: "ready"; strip: TodayStrip };

const frame = "grid gap-1 rounded-xl bg-black/20 px-3 py-2";
/** Two lines on wider screens, one on phones, whatever the count: the strip's height never moves. */
const list = "grid h-6 grid-rows-1 gap-0 overflow-hidden sm:h-12 sm:grid-rows-2";

/**
 * The next game's milestones, in two lines (one on a phone) under the game on Today, with a link to all of them
 * on the Prep tab. Read from `/api/games/<id>/milestones` once the page is in the browser, so Today's response
 * never waits on ESPN for them (in January 2027 a cold read kept Today's function open for over a minute, beside
 * everything else it served). The same height reading, late, loaded, empty or failed.
 */
export function TodayMilestones({ gameId }: { gameId: string }) {
  const { locale, t } = useI18n();
  const [state, setState] = useState<State>({ kind: "reading" });

  useEffect(() => {
    let done = false;
    const late = setTimeout(() => setState((s) => (s.kind === "reading" ? { kind: "late" } : s)), LATE_MS);
    fetch(`/api/games/${gameId}/milestones?locale=${locale}`, { cache: "no-store" })
      .then(async (res) => (res.ok ? ((await res.json()) as TodayStrip) : undefined))
      .catch(() => undefined)
      .then((strip) => {
        if (done) return;
        clearTimeout(late);
        setState(strip ? { kind: "ready", strip } : { kind: "failed" });
      });
    return () => {
      done = true;
      clearTimeout(late);
    };
  }, [gameId, locale]);

  if (state.kind === "reading") return <TodayMilestonesSkeleton />;
  const strip = state.kind === "ready" ? state.strip : undefined;
  const rows = strip?.rows ?? [];
  const empty = strip ? strip.empty : state.kind === "late" ? t("milestones.todayLate") : t("milestones.unavailable");
  return (
    <div className={frame} aria-label={t("milestones.todayTitle")} role="group">
      <div className="flex h-5 items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 font-semibold tracking-wide text-white/55 uppercase">
          <Trophy className="size-3.5" aria-hidden />
          {t("milestones.todayTitle")}
        </span>
        {(rows.length > 0 || state.kind === "late") && (
          <Link
            href={`${localePath(locale, "/prep")}?game=${gameId}#milestones`}
            className="hover:text-court-200 flex shrink-0 items-center gap-1 font-medium text-court-300"
          >
            {strip ? t("milestones.todayMore", { n: strip.total }) : t("milestones.todayOpen")}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </div>
      <ul className={list}>
        {rows.length === 0 && <li className="flex items-center truncate text-sm text-white/50">{empty}</li>}
        {rows.map((row, i) => (
          <li key={i} className={cn("flex min-w-0 items-center gap-2", i > 0 && "max-sm:hidden")}>
            <span className="min-w-0 flex-1 truncate text-sm text-white/85" title={row.basis}>
              {row.text}
            </span>
            <span
              className={cn(
                "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                row.likely ? "bg-mint-400/15 text-mint-400" : "bg-sky-400/12 text-sky-300",
              )}
            >
              {row.chip}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The same box while the numbers are read. */
function TodayMilestonesSkeleton() {
  const { t } = useI18n();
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
