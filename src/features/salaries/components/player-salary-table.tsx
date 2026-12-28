"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Select } from "@/components/ui/field";
import { Pager } from "@/components/ui/pager";
import { pageOf } from "@/features/stats/table";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { Headshot } from "@/features/transactions/components/headshot";
import { useI18n } from "@/i18n/client";
import { CONTRACT_TAGS, type ContractTag } from "../model";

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
  salary: string;
  /** The current season's contract tags (options next season, free agency next summer). */
  tags: ContractTag[];
}

/** Each tag's colors; the words carry the meaning, the color only groups them. */
const TAG_TONE: Record<ContractTag, string> = {
  ufa: "bg-mint-400/10 text-mint-400",
  rfa: "bg-mint-400/10 text-mint-400",
  playerOption: "bg-violet-400/10 text-violet-400",
  teamOption: "bg-sky-400/10 text-sky-400",
  mutualOption: "bg-white/[0.07] text-white/75",
  nonGuaranteed: "bg-gold-400/10 text-gold-400",
  partiallyGuaranteed: "bg-gold-400/10 text-gold-400",
  rookieScale: "bg-white/[0.07] text-white/60",
};

/** The contract filter: a tag, or every free agent to be. */
const FILTERS = ["expiring", ...CONTRACT_TAGS] as const;
type Filter = (typeof FILTERS)[number];
const matches = (row: SalaryRow, filter: Filter | "") =>
  !filter || (filter === "expiring" ? row.tags.includes("ufa") || row.tags.includes("rfa") : row.tags.includes(filter));

const PAGE_SIZE = 50;

/**
 * A season's players by salary, with their league rank and, for the current season, contract tags. Choosing a
 * team or a contract kind and turning pages happen in the browser, at once; the address keeps them (`team`,
 * `contract`, `page`) so a view can be shared.
 */
export function PlayerSalaryTable({ rows, teams }: { rows: SalaryRow[]; teams: { id: string; label: string }[] }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const params = useSearchParams();
  const [state, setState] = useState(() => ({
    team: teams.some((x) => x.id === params.get("team")) ? params.get("team")! : "",
    contract: FILTERS.find((f) => f === params.get("contract")) ?? ("" as Filter | ""),
    page: Number(params.get("page")) || 1,
  }));
  const update = (next: Partial<typeof state>) => {
    const merged = { ...state, ...next };
    setState(merged);
    const q = new URLSearchParams(window.location.search);
    const kept = { team: merged.team, contract: merged.contract, page: merged.page > 1 ? merged.page : "" };
    for (const [key, value] of Object.entries(kept))
      if (value) q.set(key, String(value));
      else q.delete(key);
    window.history.replaceState(null, "", `${pathname}?${q}`);
  };
  const hasTags = rows.some((r) => r.tags.length);
  const found = rows.filter((r) => (!state.team || r.teamId === state.team) && matches(r, state.contract));
  const shown = pageOf(found, PAGE_SIZE, state.page);
  const th = "pb-2 text-left text-xs font-medium text-white/45";
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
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
          {hasTags && (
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
        <p className="text-xs text-white/45 tabular-nums">
          {t("salaries.range", { first: shown.start + 1, last: shown.start + shown.rows.length, total: found.length })}
        </p>
      </div>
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
          {shown.rows.map((r) => (
            <tr key={r.id} className="border-t border-white/[0.06]">
              <td className="py-2 text-white/55 tabular-nums">{r.rank}</td>
              <td className="py-2">
                <span className="flex min-w-0 items-center gap-2.5">
                  <Headshot photo={r.photo} size={32} />
                  <span className="grid min-w-0 leading-tight">
                    <Link href={r.href} className="truncate font-medium hover:text-court-300">
                      {r.name}
                    </Link>
                    <span className="truncate text-xs text-white/45">
                      {/* Phones show the team under the name. */}
                      <span className="sm:hidden">{[r.teamLabel, r.position].filter(Boolean).join(" · ")}</span>
                      <span className="hidden sm:inline">{r.position}</span>
                    </span>
                    {r.tags.length > 0 && (
                      <span className="mt-1 flex flex-wrap gap-1">
                        {r.tags.map((tag) => (
                          <span
                            key={tag}
                            className={`rounded-full px-1.5 py-px text-[11px] font-medium whitespace-nowrap ${TAG_TONE[tag]}`}
                          >
                            {t(`salaries.tags.${tag}`)}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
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
      {shown.pages > 1 && <Pager page={shown.page} pages={shown.pages} onPage={(page) => update({ page })} t={t} />}
    </div>
  );
}
