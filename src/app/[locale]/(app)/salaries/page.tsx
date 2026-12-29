import { BadgeDollarSign } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewTabs } from "@/components/ui/view-tabs";
import { dayIn } from "@/features/calendar/model";
import { allTimePlayer, headshotUrl } from "@/features/players/all-time";
import {
  capLevelsUpdated,
  salaryPageSeasons,
  seasonCapLevels,
  seasonContracts,
  seasonSalaries,
} from "@/features/salaries/api";
import { SalaryGlossary } from "@/features/salaries/components/salary-glossary";
import { CapLines } from "@/features/salaries/components/cap-position";
import { PlayerSalaryTable, type SalaryRow } from "@/features/salaries/components/player-salary-table";
import { SeasonPicker } from "@/features/salaries/components/season-picker";
import { TeamPayrollTable } from "@/features/salaries/components/team-payroll-table";
import { contractTags, contractYears, currentSeasonEnd, searchText } from "@/features/salaries/model";
import { intlLocale } from "@/i18n/config";
import { positionName, teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import { playerName, playerZhName } from "@/i18n/player-names";
import { getLocale, getT } from "@/i18n/server";
import { getAllPlayers, getTeams } from "@/lib/espn/client";
import { formatMoney, seasonLabel } from "@/lib/format";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("salaries.title") };
}

const VIEWS = ["teams", "players"] as const;
type View = (typeof VIEWS)[number];

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function SalariesPage({ searchParams }: PageProps<"/[locale]/salaries">) {
  const t = await getT();
  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title={t("salaries.title")} subtitle={t("salaries.subtitle")} />
      <Suspense fallback={<Skeleton className="h-[640px] rounded-[var(--radius-card)]" />}>
        <Salaries searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Salaries({ searchParams }: Pick<PageProps<"/[locale]/salaries">, "searchParams">) {
  const [params, tz, teams, locale, t] = await Promise.all([
    searchParams,
    getTimeZone(),
    getTeams(),
    getLocale(),
    getT(),
  ]);
  const today = dayIn(new Date().toISOString(), tz);
  const seasons = salaryPageSeasons(today);
  const now = currentSeasonEnd(today);
  const asked = Number(one(params.season));
  const season = seasons.includes(asked) ? asked : now;
  const view: View = VIEWS.find((v) => v === one(params.view)) ?? "teams";
  const [salaries, rostered] = await Promise.all([seasonSalaries(season, today), getAllPlayers()]);
  const byId = new Map(teams.map((x) => [x.id, x]));
  const current = season === now;
  const later = season > now;
  // Cap positions and contract terms are worked out from Basketball-Reference's contracts, so for the seasons
  // they cover: the current one and the five after it.
  const counted = season >= now && seasonContracts(season) !== undefined;
  const levels = counted ? seasonCapLevels(season) : undefined;

  const tabs = VIEWS.map((v) => ({
    href: `?season=${season}&view=${v}`,
    label: t(`salaries.${v}`),
    current: v === view,
  }));
  const espnSource = current
    ? "https://www.espn.com/nba/salaries"
    : `https://www.espn.com/nba/salaries/_/year/${season}`;
  // Each source with when it was read: ESPN's list by the scheduled job (past seasons no longer change), the
  // contracts and cap lines by hand.
  const { list, contracts, rosters } = salaries.sources ?? {};
  const listStamp = list && (
    <FreshnessStamp
      at={list.at}
      cadence={current ? "manual" : "final"}
      failed={list.failed}
      source={t("sources.espn")}
    />
  );
  const sources: { href: string; label: string; stamp?: ReactNode }[] = [
    ...(later ? [] : [{ href: espnSource, label: `${t("salaries.source")} ${seasonLabel(season)}`, stamp: listStamp }]),
    ...(counted
      ? [
          {
            href: "https://www.basketball-reference.com/contracts/",
            label: t("salaries.contractsSource"),
            stamp: contracts && (
              <FreshnessStamp at={contracts} cadence="manual" source={t("sources.basketballReference")} />
            ),
          },
        ]
      : []),
    ...(levels
      ? [
          {
            ...(levels.projected
              ? { href: "https://www.spotrac.com/nba/cap", label: t("salaries.cap.projectedSource") }
              : {
                  href: `https://www.nba.com/news/nba-salary-cap-${seasonLabel(season)}-season`,
                  label: t("salaries.cap.source"),
                }),
            stamp: capLevelsUpdated && (
              <FreshnessStamp
                at={capLevelsUpdated}
                cadence="final"
                source={levels.projected ? "Spotrac" : t("sources.nba")}
                byHand
              />
            ),
          },
        ]
      : []),
  ];

  let body;
  if (!salaries.players.length) {
    body = <EmptyState icon={<BadgeDollarSign />} title={t("salaries.none")} body={t("salaries.noneBody")} />;
  } else if (view === "teams") {
    body = (
      <div className="grid gap-5">
        {levels && <CapLines levels={levels} locale={locale} t={t} />}
        <TeamPayrollTable
          payrolls={salaries.teams}
          season={season}
          levels={levels}
          teams={byId}
          locale={locale}
          t={t}
        />
      </div>
    );
  } else {
    // Photos: today's rosters, then former players ESPN has a photo of.
    const photos = new Map(rostered.flatMap((p) => (p.headshot ? [[p.id, p.headshot] as const] : [])));
    const ages = new Map(rostered.flatMap((p) => (p.age !== undefined ? [[p.id, p.age] as const] : [])));
    // With contracts: the season and the ones after it the contracts reach.
    const years = counted ? Array.from({ length: seasons[0] - season + 1 }, (_, i) => season + i) : undefined;
    const rows: SalaryRow[] = salaries.players.map((p) => {
      const team = p.team ? byId.get(p.team) : undefined;
      const words = [p.name, playerZhName(p.id), team?.name, team && teamName(team, "zh")];
      return {
        rank: p.rank,
        id: p.id,
        name: playerName({ id: p.id, name: p.name }, locale),
        href: localePath(locale, `/players/${p.id}`),
        photo: photos.get(p.id) ?? (allTimePlayer(p.id)?.photo ? headshotUrl(p.id) : undefined),
        teamId: p.team,
        teamLabel: team
          ? teamName(team, locale, true)
          : p.club
            ? t("salaries.abroad", { club: p.club })
            : t("salaries.unrostered"),
        teamLogo: team?.logo,
        position: p.position && positionName(p.position, locale),
        age: ages.get(p.id),
        salary: formatMoney(p.salary, locale),
        ...(years && {
          years: contractYears(p.salary, p.terms, years.length, p.mark).map((c) =>
            c && "salary" in c ? { ...c, salary: formatMoney(c.salary, locale) } : c,
          ),
        }),
        tags: contractTags(p.terms),
        search: searchText(words.filter(Boolean).join(" ")),
      };
    });
    const teamOptions = teams
      .map((x) => ({ id: x.id, label: teamName(x, locale) }))
      .sort((a, b) => a.label.localeCompare(b.label, intlLocale[locale]));
    // Keyed by season, so a new season starts from its first page.
    body = (
      <PlayerSalaryTable key={season} rows={rows} teams={teamOptions} seasons={years?.map((end) => seasonLabel(end))} />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ViewTabs label={t("salaries.title")} tabs={tabs} />
        <SeasonPicker
          groups={[
            { label: t("salaries.laterSeasons"), seasons: seasons.filter((end) => end > now) },
            { label: t("salaries.pastSeasons"), seasons: seasons.filter((end) => end <= now) },
          ].map((g) => ({ ...g, seasons: g.seasons.map((end) => ({ end, label: seasonLabel(end) })) }))}
          value={season}
        />
      </div>
      <Card>
        {body}
        <div className="mt-5 grid gap-1 border-t border-white/[0.06] pt-4 text-xs text-white/45">
          {current && <p>{t(counted ? "salaries.currentContracts" : "salaries.current")}</p>}
          {later && <p>{t("salaries.laterNote", { season: seasonLabel(season) })}</p>}
          {view === "teams" && !counted && <p>{t("salaries.payrollNote")}</p>}
          <ul className="mt-1 grid gap-1.5">
            {sources.map((s) => (
              <li key={s.href} className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <a href={s.href} target="_blank" rel="noreferrer" className="text-court-300 hover:text-court-400">
                  {s.label} ↗
                </a>
                {s.stamp}
              </li>
            ))}
          </ul>
          {rosters && current && <FreshnessStamp at={rosters} cadence="hours" source={t("salaries.rosterSource")} />}
        </div>
      </Card>
      {counted && <SalaryGlossary view={view} t={t} />}
    </div>
  );
}
