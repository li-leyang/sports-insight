"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Input, Select } from "@/components/ui/field";
import { TimeAgo } from "@/components/ui/time-ago";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { useI18n } from "@/i18n/client";
import { localePath } from "@/i18n/paths";
import { cn } from "@/lib/cn";

export interface BrowserTeam {
  id: string;
  name: string;
  logo?: string;
  updatedAt?: string;
  /** Its names in both languages, for the search. */
  search: string;
  rows: {
    id: string;
    name: string;
    part?: string;
    status?: string;
    /** Out, out for the season or suspended: in red. */
    out: boolean;
    /** "Expected back Jan 3", when ESPN says. */
    returns?: string;
    search: string;
  }[];
}

/** Lower case, without accents or spaces: "Dončić" finds "doncic", "斯蒂芬·库里" finds "库里". */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\s·.'-]/g, "")
    .toLowerCase();

/**
 * ESPN's whole injury list, team by team, with a search by team or player (either language) and a team filter.
 * Every team and row is rendered on the server; the filter only hides.
 */
export function InjuryBrowser({ teams, initialTeam }: { teams: BrowserTeam[]; initialTeam?: string }) {
  const { locale, t } = useI18n();
  const [q, setQ] = useState("");
  const [team, setTeam] = useState(teams.some((x) => x.id === initialTeam) ? initialTeam! : "");
  const options = useMemo(
    () => [...teams].sort((a, b) => a.name.localeCompare(b.name, locale === "zh" ? "zh-CN" : "en")),
    [teams, locale],
  );
  const needle = fold(q);
  const shown = teams
    .filter((x) => !team || x.id === team)
    .map((x) => {
      if (!needle || fold(x.search).includes(needle)) return x;
      return { ...x, rows: x.rows.filter((r) => fold(r.search).includes(needle)) };
    })
    .filter((x) => x.rows.length);
  const players = shown.reduce((n, x) => n + x.rows.length, 0);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <label className="relative block w-full sm:w-72">
          <span className="sr-only">{t("injuries.search")}</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-white/40"
          />
          <Input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("injuries.search")}
            className="pl-10"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-white/55 max-sm:w-full">
          {t("injuries.team")}
          <Select value={team} onChange={(e) => setTeam(e.target.value)} className="w-56 max-sm:flex-1">
            <option value="">{t("injuries.allTeams")}</option>
            {options.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
        </label>
        <p className="text-sm text-white/45 tabular sm:ml-auto" aria-live="polite">
          {t("injuries.players", { n: players })} · {t("injuries.teams", { n: shown.length })}
        </p>
      </div>
      {shown.length ? (
        <ul className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((x) => (
            <li
              key={x.id}
              id={`team-${x.id}`}
              className="grid gap-2 rounded-[var(--radius-card)] glass p-4 sm:p-5"
              aria-label={x.name}
            >
              <div className="flex items-center justify-between gap-2">
                <Link
                  href={localePath(locale, `/teams/${x.id}`)}
                  className="flex min-w-0 items-center gap-2 font-semibold hover:text-court-300"
                >
                  <TeamLogo src={x.logo} name={x.name} size={24} />
                  <span className="truncate">{x.name}</span>
                </Link>
                {x.updatedAt && <TimeAgo at={x.updatedAt} className="shrink-0 text-xs text-white/40" />}
              </div>
              <ul className="grid gap-1 text-sm">
                {x.rows.map((r) => (
                  <li key={r.id} className="flex items-baseline justify-between gap-2">
                    <Link
                      href={localePath(locale, `/players/${r.id}`)}
                      className="min-w-0 truncate text-white/80 hover:text-court-300"
                    >
                      {r.name}
                      {r.part && <span className="text-white/40"> · {r.part}</span>}
                    </Link>
                    <span
                      className={cn("shrink-0 text-xs font-medium", r.out ? "text-rose-300" : "text-amber-300")}
                      title={r.returns}
                    >
                      {r.status}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-[var(--radius-card)] glass py-10 text-center text-white/45">{t("injuries.noMatch")}</p>
      )}
    </div>
  );
}
