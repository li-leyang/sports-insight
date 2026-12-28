import { BadgeDollarSign } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewTabs } from "@/components/ui/view-tabs";
import { dayIn } from "@/features/calendar/model";
import { allTimePlayer, headshotUrl } from "@/features/players/all-time";
import { seasonSalaries } from "@/features/salaries/api";
import { PlayerSalaryTable, type SalaryRow } from "@/features/salaries/components/player-salary-table";
import { SeasonPicker } from "@/features/salaries/components/season-picker";
import { TeamPayrollTable } from "@/features/salaries/components/team-payroll-table";
import { currentSeasonEnd, salarySeasons } from "@/features/salaries/model";
import { intlLocale } from "@/i18n/config";
import { positionName, teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import { playerName } from "@/i18n/player-names";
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
  const seasons = salarySeasons(today);
  const asked = Number(one(params.season));
  const season = seasons.includes(asked) ? asked : seasons[0];
  const view: View = VIEWS.find((v) => v === one(params.view)) ?? "teams";
  const [salaries, rostered] = await Promise.all([seasonSalaries(season, today), getAllPlayers()]);
  const byId = new Map(teams.map((x) => [x.id, x]));
  const current = season >= currentSeasonEnd(today);

  const tabs = VIEWS.map((v) => ({
    href: `?season=${season}&view=${v}`,
    label: t(`salaries.${v}`),
    current: v === view,
  }));
  const source = current ? "https://www.espn.com/nba/salaries" : `https://www.espn.com/nba/salaries/_/year/${season}`;

  let body;
  if (!salaries.players.length) {
    body = <EmptyState icon={<BadgeDollarSign />} title={t("salaries.none")} body={t("salaries.noneBody")} />;
  } else if (view === "teams") {
    body = <TeamPayrollTable payrolls={salaries.teams} season={season} teams={byId} locale={locale} t={t} />;
  } else {
    // Photos: today's rosters, then former players ESPN has a photo of.
    const photos = new Map(rostered.flatMap((p) => (p.headshot ? [[p.id, p.headshot] as const] : [])));
    const rows: SalaryRow[] = salaries.players.map((p) => {
      const team = p.team ? byId.get(p.team) : undefined;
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
        salary: formatMoney(p.salary, locale),
      };
    });
    const teamOptions = teams
      .map((x) => ({ id: x.id, label: teamName(x, locale) }))
      .sort((a, b) => a.label.localeCompare(b.label, intlLocale[locale]));
    // Keyed by season, so a new season starts from its first page.
    body = <PlayerSalaryTable key={season} rows={rows} teams={teamOptions} />;
  }

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ViewTabs label={t("salaries.title")} tabs={tabs} />
        <SeasonPicker seasons={seasons.map((end) => ({ end, label: seasonLabel(end) }))} value={season} />
      </div>
      <Card>
        {body}
        <div className="mt-5 grid gap-1 border-t border-white/[0.06] pt-4 text-xs text-white/45">
          {current && <p>{t("salaries.current")}</p>}
          {view === "teams" && <p>{t("salaries.payrollNote")}</p>}
          <p>
            <a href={source} target="_blank" rel="noreferrer" className="text-court-300 hover:text-court-400">
              {t("salaries.source")} {seasonLabel(season)} ↗
            </a>
          </p>
        </div>
      </Card>
    </div>
  );
}
