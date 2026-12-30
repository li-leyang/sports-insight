import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { PageHeader } from "@/components/ui/page-header";
import { SearchBox } from "@/features/players/components/search-box";
import { StandingsTable } from "@/features/teams/components/standings-table";
import { TeamGrid } from "@/features/teams/components/team-grid";
import { getLocale, getT } from "@/i18n/server";
import { getStandingsFetched, getTeams } from "@/lib/espn/client";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("explore.title") };
}

export default async function ExplorePage() {
  const t = await getT();
  return (
    <div className="grid gap-10">
      <div>
        <PageHeader title={t("explore.title")} subtitle={t("explore.subtitle")} />
        <SearchBox />
      </div>
      <section>
        <Suspense
          fallback={
            <>
              <h2 className="mb-4 text-xl font-bold">{t("explore.standings")}</h2>
              <Skeleton className="h-[640px]" />
            </>
          }
        >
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

async function StandingsSection() {
  const [read, locale, t] = await Promise.all([getStandingsFetched(), getLocale(), getT()]);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-xl font-bold">{t("explore.standings")}</h2>
        <FreshnessStamp at={read.fetchedAt} cadence="hours" source={t("sources.espn")} />
      </div>
      <StandingsTable standings={read.data} locale={locale} t={t} />
    </>
  );
}

async function Teams() {
  const [teams, locale] = await Promise.all([getTeams(), getLocale()]);
  return <TeamGrid teams={teams} locale={locale} />;
}
