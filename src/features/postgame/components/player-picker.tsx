"use client";

import { ArrowUp, Check, Pencil } from "lucide-react";
import { Fragment } from "react";
import { Button } from "@/components/ui/button";
import { useOffline } from "@/features/pwa/offline-status";
import { useI18n } from "@/i18n/client";
import { positionName } from "@/i18n/names";
import { cn } from "@/lib/cn";
import { SHORTLIST_MAX } from "../inputs";
import type { RosterPlayer } from "../page-data";
import type { LiveView, ShortlistEntry } from "../types";
import { rosterName } from "./labels";
import { hasPlayed, Headshot, lineOf, TeamTile, type TeamInfo } from "./player-bits";

/**
 * Both teams' players who have played in the game, to tick the ones she may interview (up to 3 a team, on either
 * team). A player she ticked who turns out not to play stays, marked. Ticking only adds him to the list above.
 * Once the list is with PR it folds to her players' names, with a tap to change them.
 */
export function PlayerPicker({
  teams,
  rosters,
  ticked,
  live,
  pending,
  next,
  collapsed,
  onTick,
  onNext,
  onExpand,
}: {
  teams: TeamInfo[];
  rosters: Record<string, RosterPlayer[]>;
  ticked: ShortlistEntry[];
  live?: LiveView;
  /** Players whose tick is saving. */
  pending: Set<string>;
  /** What to do next once she has ticked, as a way back up from where her thumb is (PR, or Write questions). */
  next?: string;
  /** Folded: her players' names only. */
  collapsed?: boolean;
  onTick: (teamId: string, playerId: string, on: boolean) => void;
  onNext: () => void;
  onExpand: () => void;
}) {
  const { t, locale } = useI18n();
  const { offline } = useOffline();
  const byId = new Map(Object.values(rosters).flatMap((list) => list.map((p) => [p.id, p] as const)));
  if (collapsed) {
    return (
      <section
        aria-labelledby="postgame-picker"
        className="grid grid-cols-1 gap-3 rounded-[var(--radius-card)] glass p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="postgame-picker" className="min-w-0 flex-1 scroll-mt-48 text-lg font-bold">
            {t("postgame.picker.title")}
          </h2>
          <Button type="button" variant="secondary" onClick={onExpand} className="w-fit">
            <Pencil className="size-4" />
            {t("postgame.picker.change")}
          </Button>
        </div>
        <ul className="grid grid-cols-1 gap-2">
          {teams
            .filter((team) => ticked.some((e) => e.teamId === team.id))
            .map((team) => (
              <li key={team.id} className="flex min-w-0 items-center gap-2 text-base">
                <TeamTile team={team} size={20} />
                <span className="min-w-0 flex-1 truncate text-white/80">
                  {ticked
                    .filter((e) => e.teamId === team.id)
                    .map((e) => {
                      const p = byId.get(e.playerId);
                      return p ? rosterName(p, locale) : e.playerId;
                    })
                    .join(locale === "zh" ? "、" : ", ")}
                </span>
              </li>
            ))}
        </ul>
      </section>
    );
  }
  return (
    <section
      aria-labelledby="postgame-picker"
      className="@container grid grid-cols-1 gap-4 rounded-[var(--radius-card)] glass p-4 sm:p-5"
    >
      <header className="grid gap-1">
        <h2 id="postgame-picker" className="scroll-mt-48 text-lg font-bold">
          {t("postgame.picker.title")}
        </h2>
        <p className="text-sm text-white/60">{t("postgame.picker.hint", { max: SHORTLIST_MAX })}</p>
      </header>
      {teams.map((team) => {
        const mine = ticked.filter((e) => e.teamId === team.id);
        const full = mine.length >= SHORTLIST_MAX;
        // Who has played (and anyone she ticked), the most points first.
        const ordered = [...(rosters[team.id] ?? [])]
          .filter((p) => hasPlayed(live, p.id) || mine.some((e) => e.playerId === p.id))
          .sort((a, b) => (live?.lines[b.id]?.pts ?? -1) - (live?.lines[a.id]?.pts ?? -1));
        return (
          <div key={team.id} className="grid grid-cols-1 gap-2">
            <h3 className="flex items-center gap-2 text-base font-semibold">
              <TeamTile team={team} size={24} />
              <span className="min-w-0 flex-1 truncate">{team.name}</span>
              <span className={cn("shrink-0 text-sm font-medium", full ? "text-gold-400" : "text-white/50")}>
                {t("postgame.picker.count", { n: mine.length, max: SHORTLIST_MAX })}
              </span>
            </h3>
            {full && <p className="text-sm text-gold-400">{t("postgame.picker.full", { max: SHORTLIST_MAX })}</p>}
            {ordered.length === 0 ? (
              <p className="text-sm text-white/50">
                {rosters[team.id]?.length ? t("postgame.picker.nobodyYet") : t("postgame.picker.noRoster")}
              </p>
            ) : (
              <ul
                aria-label={t("postgame.picker.roster", { team: team.name })}
                className="grid grid-cols-3 gap-1.5 @lg:grid-cols-4 @3xl:grid-cols-6"
              >
                {ordered.map((p) => {
                  const on = mine.some((e) => e.playerId === p.id);
                  const line = hasPlayed(live, p.id) ? lineOf(live, p.id, t) : t("postgame.players.notPlayed");
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        disabled={(!on && full) || pending.has(p.id) || offline}
                        onClick={() => onTick(team.id, p.id, !on)}
                        className={cn(
                          "relative grid h-full min-h-28 w-full justify-items-center gap-1 rounded-2xl px-1.5 py-2.5 text-center transition disabled:opacity-35",
                          on ? "bg-court-500/20 ring-1 ring-court-400/60" : "bg-white/[0.04] hover:bg-white/[0.08]",
                        )}
                      >
                        {on && (
                          <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-court-400 text-ink-950">
                            <Check className="size-3.5" strokeWidth={3} aria-hidden />
                          </span>
                        )}
                        <Headshot player={p} size={48} />
                        <span className="line-clamp-2 text-sm leading-tight font-semibold">
                          {rosterName(p, locale)}
                        </span>
                        <span className="text-xs leading-tight text-white/50">
                          {/* Wraps between stats, never inside one ("4助" stays whole). */}
                          {(
                            line ??
                            [p.jersey && `#${p.jersey}`, p.position && positionName(p.position, locale)]
                              .filter(Boolean)
                              .join(" · ")
                          )
                            .split(" · ")
                            .map((part, i, all) => (
                              <Fragment key={i}>
                                <span className="whitespace-nowrap">
                                  {part}
                                  {i < all.length - 1 && " ·"}
                                </span>
                                {i < all.length - 1 && " "}
                              </Fragment>
                            ))}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
      {next && (
        <button
          type="button"
          onClick={onNext}
          className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-white/[0.06] px-4 text-base font-semibold text-court-300 transition hover:bg-white/[0.1]"
        >
          <ArrowUp className="size-5 shrink-0" aria-hidden />
          {next}
        </button>
      )}
    </section>
  );
}
