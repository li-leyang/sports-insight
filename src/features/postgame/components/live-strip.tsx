"use client";

import { Scale } from "lucide-react";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { liveParts } from "@/features/games/status";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { DUAL_MODE_MARGIN } from "../checkpoints";
import type { LiveView, Mode } from "../types";

/**
 * The game right now: the score, the period and clock (or Final) with when ESPN was read, and the banner while it
 * is close late (both teams are prepared).
 */
export function LiveStrip({
  live,
  mode,
  failed,
  names,
}: {
  live?: LiveView;
  mode: Mode;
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
