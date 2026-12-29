"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Input, Select } from "@/components/ui/field";
import { Pager } from "@/components/ui/pager";
import { ScrollX } from "@/components/ui/scroll-x";
import { pageOf } from "@/features/stats/table";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { Headshot } from "@/features/transactions/components/headshot";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { CONTRACT_TAGS, type ContractCell, type ContractTag, searchText, type YearMark } from "../model";

/** One season of a contract in the table, its salary written out. */
export type SalaryCell = ContractCell<string>;

/** A player's row, written on the server in the reader's language. */
export interface SalaryRow {
  rank: number;
  id: string;
  name: string;
  href: string;
  photo?: string;
  teamId?: string;
  /** The team's short name, or the club abroad. */
  teamLabel?: string;
  teamLogo?: string;
  position?: string;
  age?: number;
  salary: string;
  /** The current season and the five after it, when the contracts cover the season. */
  years?: SalaryCell[];
  /** The current season's contract tags (options next season, free agency next summer). */
  tags: ContractTag[];
  /** Names (English and Chinese) and team, lower case without accents (`searchText`), for the search box. */
  search: string;
}

/** Each mark's colors; the words carry the meaning, the color only groups them. */
const TONE: Record<YearMark | "ufa" | "rfa", string> = {
  playerOption: "bg-violet-400/12 text-violet-400",
  teamOption: "bg-sky-400/12 text-sky-400",
  mutualOption: "bg-white/[0.08] text-white/75",
  nonGuaranteed: "bg-gold-400/12 text-gold-400",
  partiallyGuaranteed: "bg-gold-400/12 text-gold-400",
  ufa: "bg-mint-400/12 text-mint-400",
  rfa: "bg-rose-400/12 text-rose-400",
};

/** The legend's solid swatch for each color. */
const SWATCH: Record<YearMark | "ufa" | "rfa", string> = {
  playerOption: "bg-violet-400",
  teamOption: "bg-sky-400",
  mutualOption: "bg-white/60",
  nonGuaranteed: "bg-gold-400",
  partiallyGuaranteed: "bg-gold-400",
  ufa: "bg-mint-400",
  rfa: "bg-rose-400",
};

/** The contract filter: a tag, or every free agent to be. */
const FILTERS = ["expiring", ...CONTRACT_TAGS] as const;
type Filter = (typeof FILTERS)[number];
const matches = (row: SalaryRow, filter: Filter | "") =>
  !filter || (filter === "expiring" ? row.tags.includes("ufa") || row.tags.includes("rfa") : row.tags.includes(filter));

const PAGE_SIZE = 50;

/**
 * A season's players by salary, with their league rank. For the current season each row also has the player's
 * position and age and his contract season by season, this one and the five after it, with options, partial
 * guarantees and the free agency it ends in marked. Searching, choosing a team or a contract kind and turning
 * pages happen in the browser, at once; the address keeps them (`q`, `team`, `contract`, `page`) so a view can
 * be shared.
 */
export function PlayerSalaryTable({
  rows,
  teams,
  seasons,
}: {
  rows: SalaryRow[];
  teams: { id: string; label: string }[];
  /** The labels of the seasons in `years` ("2026-27"), when rows have them. */
  seasons?: string[];
}) {
  const { t } = useI18n();
  const pathname = usePathname();
  const params = useSearchParams();
  const [state, setState] = useState(() => ({
    q: params.get("q") ?? "",
    team: teams.some((x) => x.id === params.get("team")) ? params.get("team")! : "",
    contract: FILTERS.find((f) => f === params.get("contract")) ?? ("" as Filter | ""),
    page: Number(params.get("page")) || 1,
  }));
  const update = (next: Partial<typeof state>) => {
    const merged = { ...state, ...next };
    setState(merged);
    const q = new URLSearchParams(window.location.search);
    const kept = {
      q: merged.q,
      team: merged.team,
      contract: merged.contract,
      page: merged.page > 1 ? merged.page : "",
    };
    for (const [key, value] of Object.entries(kept))
      if (value) q.set(key, String(value));
      else q.delete(key);
    window.history.replaceState(null, "", `${pathname}?${q}`);
  };
  const words = searchText(state.q).split(/\s+/).filter(Boolean);
  const found = rows.filter(
    (r) =>
      (!state.team || r.teamId === state.team) &&
      matches(r, state.contract) &&
      words.every((w) => r.search.includes(w)),
  );
  const shown = pageOf(found, PAGE_SIZE, state.page);
  const range = t("salaries.range", {
    first: found.length ? shown.start + 1 : 0,
    last: shown.start + shown.rows.length,
    total: found.length,
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <label className="relative block w-full sm:w-64">
            <span className="sr-only">{t("salaries.search")}</span>
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-white/40"
            />
            <Input
              type="search"
              value={state.q}
              onChange={(e) => update({ q: e.target.value, page: 1 })}
              placeholder={t("salaries.searchPlaceholder")}
              className="pl-10"
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-white/55">
            {t("salaries.team")}
            <Select value={state.team} onChange={(e) => update({ team: e.target.value, page: 1 })} className="w-56">
              <option value="">{t("salaries.allTeams")}</option>
              {teams.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </Select>
          </label>
          {seasons && (
            <label className="flex items-center gap-2 text-sm text-white/55">
              {t("salaries.contract")}
              <Select
                value={state.contract}
                onChange={(e) => update({ contract: e.target.value as Filter | "", page: 1 })}
                className="w-56"
              >
                <option value="">{t("salaries.allContracts")}</option>
                {FILTERS.map((f) => (
                  <option key={f} value={f}>
                    {t(`salaries.filters.${f}`)}
                  </option>
                ))}
              </Select>
            </label>
          )}
        </div>
        <p className="text-xs text-white/45 tabular-nums">{range}</p>
      </div>
      {seasons && <Legend t={t} />}
      {!found.length ? (
        <p className="py-10 text-center text-sm text-white/45">{t("salaries.noMatch")}</p>
      ) : seasons ? (
        <ContractTable rows={shown.rows} seasons={seasons} t={t} />
      ) : (
        <SeasonTable rows={shown.rows} t={t} />
      )}
      {shown.pages > 1 && <Pager page={shown.page} pages={shown.pages} onPage={(page) => update({ page })} t={t} />}
    </div>
  );
}

type T = ReturnType<typeof useI18n>["t"];
const th = "pb-2 text-left text-xs font-medium whitespace-nowrap text-white/45";

/** The player: photo, name (a link), and under it `sub` (the team, by default, with its logo). */
function PlayerCell({ r, sub, logo = true }: { r: SalaryRow; sub?: string; logo?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Headshot photo={r.photo} size={32} />
      <span className="grid min-w-0 leading-tight">
        <Link href={r.href} className="truncate font-medium hover:text-court-300">
          {r.name}
        </Link>
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-white/45">
          {logo && r.teamLogo && <TeamLogo src={r.teamLogo} name="" size={14} />}
          <span className="truncate">{sub ?? r.teamLabel}</span>
        </span>
      </span>
    </span>
  );
}

/** Past seasons: rank, player, team and salary. */
function SeasonTable({ rows, t }: { rows: SalaryRow[]; t: T }) {
  return (
    <table className="w-full table-fixed text-sm">
      <thead>
        <tr>
          <th className={`${th} w-12`}>{t("salaries.rank")}</th>
          <th className={th}>{t("salaries.player")}</th>
          <th className={`${th} hidden w-44 sm:table-cell`}>{t("salaries.team")}</th>
          <th className={`${th} w-28 text-right sm:w-32`}>{t("salaries.salary")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="border-t border-white/[0.06]">
            <td className="py-2 text-white/55 tabular-nums">{r.rank}</td>
            <td className="py-2">
              {/* Phones show the team under the name, wider screens the position. */}
              <span className="block sm:hidden">
                <PlayerCell r={r} logo={false} sub={[r.teamLabel, r.position].filter(Boolean).join(" · ")} />
              </span>
              <span className="hidden sm:block">
                <PlayerCell r={r} logo={false} sub={r.position ?? ""} />
              </span>
            </td>
            <td className="hidden py-2 sm:table-cell">
              <span className="flex min-w-0 items-center gap-2 text-white/70">
                {r.teamLogo && <TeamLogo src={r.teamLogo} name="" size={20} />}
                <span className="truncate">{r.teamLabel}</span>
              </span>
            </td>
            <td className="py-2 text-right font-semibold tabular-nums">{r.salary}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * The current season: the player pinned on the left while the seasons scroll on narrow screens. The pinned
 * column turns opaque, with an edge, only while the seasons pass under it.
 */
function ContractTable({ rows, seasons, t }: { rows: SalaryRow[]; seasons: string[]; t: T }) {
  const pinned = cn(
    "sticky left-0 z-10 group-data-scrolled/scroll:bg-card",
    "before:absolute before:inset-y-0 before:right-full before:hidden before:w-5 before:bg-card sm:before:w-6",
    "after:absolute after:inset-y-0 after:left-full after:hidden after:w-3 after:bg-linear-to-r after:from-black/35",
    "group-data-scrolled/scroll:before:block group-data-scrolled/scroll:after:block",
  );
  const cell = "border-t border-white/[0.06] px-2 py-2";
  return (
    <ScrollX className="-mx-5 px-5 sm:-mx-6 sm:px-6">
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th scope="col" className={cn(pinned, th, "pr-3")}>
              <span className="flex gap-2 sm:gap-3">
                <span className="w-6 sm:w-7">
                  <span className="sm:hidden">#</span>
                  <span className="hidden sm:inline">{t("salaries.rank")}</span>
                </span>
                {t("salaries.player")}
              </span>
            </th>
            <th scope="col" className={cn(th, "px-2")}>
              {t("salaries.position")}
            </th>
            <th scope="col" className={cn(th, "px-2 text-right")}>
              {t("salaries.age")}
            </th>
            {seasons.map((s) => (
              <th key={s} scope="col" className={cn(th, "w-26 min-w-26 px-2 text-right tabular-nums")}>
                {s}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row" className={cn(pinned, "border-t border-white/[0.06] py-2 pr-3 text-left font-normal")}>
                <span className="flex w-40 items-center gap-2 sm:w-60 sm:gap-3">
                  <span className="w-6 shrink-0 text-white/55 tabular-nums sm:w-7">{r.rank}</span>
                  <span className="min-w-0">
                    <PlayerCell r={r} />
                  </span>
                </span>
              </th>
              <td className={cn(cell, "whitespace-nowrap text-white/70")}>{r.position}</td>
              <td className={cn(cell, "text-right text-white/70 tabular-nums")}>{r.age}</td>
              {seasons.map((s, i) => (
                <td key={s} className={cn(cell, "text-right")}>
                  <Year cell={r.years?.[i]} t={t} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollX>
  );
}

/** A season's salary, tinted and labeled by its option or guarantee; or the free agency the contract ends in. */
function Year({ cell, t }: { cell: SalaryCell; t: T }) {
  if (!cell) return null;
  if ("freeAgent" in cell)
    return (
      <span
        className={cn("inline-block rounded-md px-2 py-1 text-xs font-semibold", TONE[cell.freeAgent])}
        title={t(`salaries.filters.${cell.freeAgent}`)}
      >
        {cell.freeAgent.toUpperCase()}
      </span>
    );
  if (!cell.mark) return <span className="px-2 font-semibold whitespace-nowrap tabular-nums">{cell.salary}</span>;
  return (
    <span className={cn("inline-grid justify-items-end rounded-md px-2 py-1 leading-tight", TONE[cell.mark])}>
      <span className="font-semibold whitespace-nowrap tabular-nums">{cell.salary}</span>
      <span className="text-[11px] font-medium whitespace-nowrap">{t(`salaries.tags.${cell.mark}`)}</span>
    </span>
  );
}

/** What the colors mean. */
function Legend({ t }: { t: T }) {
  const items = [
    ["playerOption", t("salaries.tags.playerOption")],
    ["teamOption", t("salaries.tags.teamOption")],
    ["mutualOption", t("salaries.tags.mutualOption")],
    ["nonGuaranteed", t("salaries.legend.guarantee")],
    ["ufa", t("salaries.filters.ufa")],
    ["rfa", t("salaries.filters.rfa")],
  ] as const;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-white/55">
      {items.map(([key, label]) => (
        <li key={key} className="flex items-center gap-1.5">
          <span aria-hidden className={cn("size-2.5 rounded-full", SWATCH[key])} />
          {label}
        </li>
      ))}
    </ul>
  );
}
