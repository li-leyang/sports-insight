"use client";

import { Check, LoaderCircle, Scale } from "lucide-react";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { liveParts } from "@/features/games/status";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { DUAL_MODE_MARGIN, timeline, type Checkpoint } from "../checkpoints";
import type { LiveView, Mode, QuestionSetView, RunView } from "../types";
import { checkpointLabel } from "./labels";

/**
 * The game right now: the score, the period and clock (or Final) with when ESPN was read, the checkpoints with
 * where each one's sets stand, and the dual-mode banner while it is close late.
 */
export function LiveStrip({
  live,
  mode,
  sets,
  runs,
  failed,
  names,
}: {
  live?: LiveView;
  mode: Mode;
  sets: QuestionSetView[];
  runs: RunView[];
  failed: boolean;
  names: { away: string; home: string };
}) {
  const { t, locale } = useI18n();
  if (!live) {
    return (
      <p className="rounded-2xl bg-white/[0.04] px-4 py-3 text-sm text-white/60">{t("postgame.live.unavailable")}</p>
    );
  }
  const status =
    live.state === "pre"
      ? t("postgame.live.pre")
      : live.state === "post"
        ? t("postgame.live.final")
        : (() => {
            const parts = liveParts(
              { period: live.period, clock: live.betweenPeriods ? "0.0" : live.clock, statusDetail: live.statusDetail },
              locale,
            );
            return parts.clock ? `${parts.period} ${parts.clock}` : parts.period;
          })();
  const steps = timeline({
    state: live.state,
    period: live.period,
    clock: live.clock,
    betweenPeriods: live.betweenPeriods,
    homeScore: live.home.score,
    awayScore: live.away.score,
  });
  const stepState = (id: Checkpoint, reached: boolean) => {
    if (runs.some((r) => r.checkpoint === id && r.status === "running")) return "writing";
    if (sets.some((s) => s.checkpoint === id)) return "ready";
    if (runs.some((r) => r.checkpoint === id && r.status === "failed")) return "failed";
    return reached ? "reached" : "ahead";
  };
  const side = (s: LiveView["home"], name: string) => (
    <span className={cn("flex min-w-0 items-baseline gap-2", live.state === "post" && !s.winner && "text-white/45")}>
      <span className="truncate text-sm font-semibold sm:text-base">{name}</span>
      <span className="text-2xl font-bold tabular sm:text-3xl">{live.state === "pre" ? "-" : s.score}</span>
    </span>
  );
  return (
    <section aria-label={t("postgame.live.label")} className="grid grid-cols-1 gap-3">
      <div className="grid grid-cols-1 gap-1.5 rounded-[var(--radius-card)] glass px-4 py-3 sm:px-5">
        <div className="flex items-center justify-between gap-3">
          {side(live.away, names.away)}
          <span
            className={cn(
              "shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
              live.state === "in" ? "bg-rose-400/15 text-rose-400" : "bg-white/[0.08] text-white/70",
            )}
          >
            {status}
          </span>
          <span className="flex min-w-0 justify-end">{side(live.home, names.home)}</span>
        </div>
        <FreshnessStamp
          at={live.fetchedAt}
          cadence="live"
          source={t("sources.espn")}
          failed={failed}
          className="justify-self-center"
        />
      </div>
      <ol aria-label={t("postgame.timeline.label")} className="scrollbar-none flex gap-1.5 overflow-x-auto">
        {steps.map(({ id, reached }) => {
          const state = stepState(id, reached);
          return (
            <li
              key={id}
              data-state={state}
              className={cn(
                "flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold whitespace-nowrap",
                state === "ready" && "bg-mint-400/15 text-mint-400",
                state === "writing" && "bg-sky-400/15 text-sky-400",
                state === "failed" && "bg-amber-300/15 text-amber-300",
                state === "reached" && "bg-white/[0.08] text-white/70",
                state === "ahead" && "bg-white/[0.03] text-white/35",
              )}
            >
              {state === "ready" && <Check className="size-3.5" aria-hidden />}
              {state === "writing" && <LoaderCircle className="size-3.5 animate-spin" aria-hidden />}
              {checkpointLabel(id, t, locale)}
              <span className="sr-only">: {t(`postgame.timeline.${state}`)}</span>
            </li>
          );
        })}
      </ol>
      {mode === "dual" && (
        <p
          role="status"
          className="flex items-start gap-2.5 rounded-2xl bg-gold-400/12 px-4 py-3 text-sm text-gold-400 ring-1 ring-gold-400/30"
        >
          <Scale className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <strong className="font-semibold">{t("postgame.dual.title")}</strong>{" "}
            {t("postgame.dual.body", { margin: DUAL_MODE_MARGIN })}
          </span>
        </p>
      )}
    </section>
  );
}
