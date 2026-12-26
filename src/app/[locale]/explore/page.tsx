import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { SearchBox } from "@/features/players/components/search-box";
import { buildSearchIndex } from "@/features/players/search-index";
import { StandingsTable } from "@/features/teams/components/standings-table";
import { TeamGrid } from "@/features/teams/components/team-grid";
import { getLocale, getT } from "@/i18n/server";
import { getAllPlayers, getStandings, getTeams } from "@/lib/espn/client";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("explore.title") };
}

export default async function ExplorePage() {
  const t = await getT();
  return (
    <div className="grid gap-10">
      <div>
        <PageHeader title={t("explore.title")} />
        <Suspense fallback={<Skeleton className="h-16 rounded-full" />}>
          <Search />
        </Suspense>
      </div>
      <section>
        <h2 className="mb-4 text-xl font-bold">{t("explore.standings")}</h2>
        <Suspense fallback={<Skeleton className="h-[640px]" />}>
          <StandingsSection />
        </Suspense>
      </section>
      <section>
        <h2 className="mb-4 text-xl font-bold">{t("explore.teams")}</h2>
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Teams />
        </Suspense>
      </section>
    </div>
  );
}

async function Search() {
  const [players, teams, locale] = await Promise.all([getAllPlayers(), getTeams(), getLocale()]);
  return <SearchBox entries={buildSearchIndex(players, teams, locale)} />;
}

async function StandingsSection() {
  const [standings, locale, t] = await Promise.all([getStandings(), getLocale(), getT()]);
  return <StandingsTable standings={standings} locale={locale} t={t} />;
}

async function Teams() {
  const [teams, locale] = await Promise.all([getTeams(), getLocale()]);
  return <TeamGrid teams={teams} locale={locale} />;
}
