"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { TeamLogo } from "@/features/teams/components/team-logo";
import type { ScoreRow } from "../scoreboard";

/** How often scores are checked while a game is on (or due to start). */
const POLL_MS = 20_000;

/**
 * The league's games on the reader's day, away above home, tip-off in their own time. While a game is on or
 * due, scores are checked every 20 seconds (when the page is in view), so they move without a reload.
 */
export function ScoreboardList({ initial }: { initial: ScoreRow[] }) {
  const { locale, t } = useI18n();
  const [rows, setRows] = useState(initial);
  // Set once a game still listed as to come reaches its tip-off time (it may tip late).
  const [due, setDue] = useState(false);
  const live = rows.some((r) => r.state === "in");
  const waiting = rows.some((r) => r.state === "pre");
  const active = live || (due && waiting);

  useEffect(() => {
    const until = rows.filter((r) => r.state === "pre").map((r) => Date.parse(r.start) - Date.now());
    if (!until.length) return;
    const timer = setTimeout(() => setDue(true), Math.min(Math.max(0, Math.min(...until)), 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [rows]);

  useEffect(() => {
    if (!active) return;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const res = await fetch(`/api/scoreboard?locale=${locale}`, { cache: "no-store" }).catch(() => undefined);
      if (!res?.ok) return;
      setRows(((await res.json()) as { rows: ScoreRow[] }).rows);
    };
    check();
    const timer = setInterval(check, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, locale]);

  if (rows.length === 0) return <p className="py-6 text-center text-white/45">{t("today.noGamesToday")}</p>;
  const allOver = rows.every((r) => r.state === "post");
  return (
    <div className="grid gap-3">
      {allOver && <p className="text-sm text-white/55">{t("today.allFinal")}</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {rows.map((g) => (
          <li key={g.id} className="flex items-center gap-3 rounded-2xl bg-white/[0.04] p-3">
            <div className="grid min-w-0 flex-1 gap-2">
              {g.sides.map((s) => (
                <Link key={s.id} href={s.href} className="flex items-center gap-2 hover:text-court-300">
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
            <div className="grid w-22 shrink-0 justify-items-end gap-1 text-right text-sm">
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
    </div>
  );
}
