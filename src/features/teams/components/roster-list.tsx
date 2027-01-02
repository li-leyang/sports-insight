import Image from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { countryName, flagEmoji, playerCountry } from "@/features/players/country";
import type { PlayerStats } from "@/features/stats/model";
import { intlLocale, type Locale } from "@/i18n/config";
import { injuryStatusName, positionName } from "@/i18n/names";
import { playerName } from "@/i18n/player-names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { ScrollX } from "@/components/ui/scroll-x";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import type { PlayerSummary } from "@/lib/nba/types";
import { rosterGroups } from "../roster";
import { dateTimeFormat, numberFormat } from "@/lib/intl";

/** A cell's value, or a dash when there is none. */
const shownValue = (v: ReactNode) => (v === undefined || v === null || v === false || v === "" ? "-" : v);

interface Column {
  label: string;
  cell: (p: PlayerSummary, s: PlayerStats | undefined) => ReactNode;
  strong?: boolean;
  /** Text, not a number: left aligned. */
  text?: boolean;
}

/**
 * The roster by position (forwards, centers, guards), starters first, with each player's bio, this regular
 * season's per-game numbers and salary. Wider than a phone, so it scrolls sideways with the names pinned.
 * Salaries are this season's from the salary rankings (the Salaries page's numbers), so players ESPN's roster
 * has no contract for still show theirs; years left come from the contract.
 */
export function RosterList({
  players,
  salaries,
  stats,
  starters,
  locale,
  t,
}: {
  players: PlayerSummary[];
  /** This season's salary by player id, from the salary rankings; 0 for a two-way contract. */
  salaries: Map<string, number>;
  /** This regular season's numbers by player id. */
  stats: Map<string, PlayerStats>;
  /** Who started the team's latest game. */
  starters: Set<string>;
  locale: Locale;
  t: Translate;
}) {
  const salary = (p: PlayerSummary) => salaries.get(p.id) ?? p.contract?.salary;
  const groups = rosterGroups(players, starters, (id) => stats.get(id)?.min, salary);
  const one = numberFormat(intlLocale[locale], { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const born = dateTimeFormat(intlLocale[locale], {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    timeZone: "UTC",
  });
  const avg = (v: number | undefined) => (v === undefined ? undefined : one.format(v));
  const columns: Column[] = [
    {
      label: t("roster.age"),
      cell: (p) =>
        p.age !== undefined && (
          <span className="grid">
            <span>{p.age}</span>
            {p.birthDate && (
              <span className="text-[11px] text-white/40">{born.format(new Date(`${p.birthDate}T00:00:00Z`))}</span>
            )}
          </span>
        ),
    },
    {
      label: t("roster.country"),
      text: true,
      cell: (p) => {
        const code = playerCountry(p.id);
        return (
          code && (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden>{flagEmoji(code)}</span>
              {countryName(code, intlLocale[locale])}
            </span>
          )
        );
      },
    },
    { label: t("roster.gp"), cell: (_, s) => s?.games },
    { label: t("roster.gs"), cell: (_, s) => s?.starts },
    { label: t("roster.min"), cell: (_, s) => avg(s?.min) },
    { label: t("roster.pts"), cell: (_, s) => avg(s?.pts), strong: true },
    { label: t("roster.reb"), cell: (_, s) => avg(s?.reb) },
    { label: t("roster.ast"), cell: (_, s) => avg(s?.ast) },
    { label: t("roster.stl"), cell: (_, s) => avg(s?.stl) },
    { label: t("roster.blk"), cell: (_, s) => avg(s?.blk) },
    { label: t("roster.fg"), cell: (_, s) => avg(s?.fgPct) },
    { label: t("roster.tp"), cell: (_, s) => avg(s?.tpPct) },
    { label: t("roster.ft"), cell: (_, s) => avg(s?.ftPct) },
    {
      label: t("roster.salary"),
      cell: (p) => {
        const usd = salary(p);
        if (usd === 0) return <span className="text-white/60">{t("salaries.twoWay")}</span>;
        return (
          usd !== undefined && (
            <span className="grid">
              <span className="font-semibold text-white">{formatMoney(usd, locale)}</span>
              {p.contract && (
                <span className="text-[11px] text-white/40">
                  {t("player.yearsLeft")}: {p.contract.yearsRemaining}
                </span>
              )}
            </span>
          )
        );
      },
    },
  ];
  // Pinned so names stay in view while the numbers scroll; opaque, with an edge, only while they pass under.
  // The scroller runs into the card's padding, where numbers would show to the left of the pinned names, so
  // while scrolled the background reaches out over it (`before`), with a soft edge on the right (`after`).
  const pinned = cn(
    "sticky left-0 z-10 group-data-scrolled/scroll:bg-card",
    "before:absolute before:inset-y-0 before:right-full before:hidden before:w-5 before:bg-card sm:before:w-6",
    "after:absolute after:inset-y-0 after:left-full after:hidden after:w-3 after:bg-linear-to-r after:from-black/35",
    "group-data-scrolled/scroll:before:block group-data-scrolled/scroll:after:block",
  );
  return (
    <div className="grid gap-3">
      <ScrollX className="-mx-5 px-5 sm:-mx-6 sm:px-6">
        <table className="w-full text-sm">
          <thead className="text-xs text-white/40">
            <tr>
              <th scope="col" className={cn(pinned, "py-1.5 pr-3 text-left font-medium")}>
                {t("roster.player")}
              </th>
              {columns.map((c) => (
                <th
                  key={c.label}
                  scope="col"
                  className={cn("px-1.5 py-1.5 font-medium whitespace-nowrap", c.text ? "text-left" : "text-right")}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map(({ group, players: shown }) => (
              <Fragment key={group}>
                <tr>
                  <th colSpan={columns.length + 1} scope="colgroup" className="pt-5 pb-2 text-left">
                    <span className="sticky left-0 inline-block pr-3 text-xs font-semibold tracking-wide text-white/55">
                      {t(`roster.groups.${group}`)} · {shown.length}
                    </span>
                  </th>
                </tr>
                {shown.map((p) => {
                  const s = stats.get(p.id);
                  return (
                    <tr key={p.id} className="group">
                      <th scope="row" className={cn(pinned, "border-t border-white/5 py-2 pr-3 text-left font-normal")}>
                        <Link
                          href={localePath(locale, `/players/${p.id}`)}
                          className="flex w-44 items-center gap-2.5 sm:w-56"
                        >
                          <span className="relative size-9 shrink-0 overflow-hidden rounded-full bg-white/8">
                            {p.headshot && (
                              <Image src={p.headshot} alt="" fill sizes="36px" className="object-cover object-top" />
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-semibold group-hover:underline">
                              {playerName(p, locale)}
                            </span>
                            <span className="flex items-center gap-1.5 text-xs text-white/45">
                              <span className="truncate">
                                {[p.jersey && `#${p.jersey}`, p.position && positionName(p.position, locale)]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                              {starters.has(p.id) && (
                                <span className="shrink-0 rounded-full bg-court-500/15 px-1.5 text-[11px] font-medium text-court-300">
                                  {t("roster.starter")}
                                </span>
                              )}
                              {p.injuryStatus && (
                                <span className="shrink-0 rounded-full bg-rose-400/15 px-1.5 text-[11px] font-medium text-rose-400">
                                  {injuryStatusName(p.injuryStatus, locale)}
                                </span>
                              )}
                            </span>
                          </span>
                        </Link>
                      </th>
                      {columns.map((c) => (
                        <td
                          key={c.label}
                          className={cn(
                            "border-t border-white/5 px-1.5 py-2 whitespace-nowrap tabular",
                            c.text ? "text-left" : "text-right",
                            c.strong ? "font-bold text-white" : "text-white/75",
                          )}
                        >
                          {shownValue(c.cell(p, s))}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </ScrollX>
      <p className="text-xs text-white/40">{t("roster.note")}</p>
    </div>
  );
}
