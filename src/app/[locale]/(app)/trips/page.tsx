import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireUser } from "@/features/auth/components/require-user";
import { dayIn } from "@/features/calendar/model";
import { getProfile, temperatureUnitFor } from "@/features/profile/api";
import { getGmailLink, getImportLog, syncGmailIfStale } from "@/features/travel-import/api";
import { EmailImports, type GmailOutcome } from "@/features/travel-import/components/email-imports";
import { getTrips } from "@/features/trips/api";
import { TripsView } from "@/features/trips/components/trips-view";
import { daysBetween, getCityForecast } from "@/features/weather/api";
import { getLocale, getT } from "@/i18n/server";
import type { DayForecast } from "@/lib/open-meteo/types";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("trips.title") };
}

const OUTCOMES: GmailOutcome[] = ["connected", "denied", "scope", "failed"];

export default async function TripsPage({ searchParams }: PageProps<"/[locale]/trips">) {
  const t = await getT();
  return (
    // The header lives in TripsView, so the "New trip" button can sit beside the title.
    <Suspense
      fallback={
        <>
          <PageHeader title={t("trips.title")} subtitle={t("trips.subtitle")} />
          <Skeleton className="h-96" />
        </>
      }
    >
      <RequireUser>{(user) => <TripsContent userId={user.id} searchParams={searchParams} />}</RequireUser>
    </Suspense>
  );
}

async function TripsContent({
  userId,
  searchParams,
}: {
  userId: string;
  searchParams: PageProps<"/[locale]/trips">["searchParams"];
}) {
  const [trips, profile, tz, locale, log, gmail, params] = await Promise.all([
    getTrips({ includeCancelled: true }),
    getProfile(userId),
    getTimeZone(),
    getLocale(),
    getImportLog(),
    getGmailLink(),
    searchParams,
  ]);
  const outcome = OUTCOMES.find((o) => o === params.gmail);
  syncGmailIfStale(userId, gmail);
  const today = dayIn(new Date().toISOString(), tz);
  const weather: Record<string, DayForecast[]> = {};
  await Promise.all(
    trips
      .filter((trip) => trip.city && trip.endsOn >= today)
      .map(async (trip) => {
        weather[trip.id] = daysBetween(await getCityForecast(trip.city!), trip.startsOn, trip.endsOn);
      }),
  );
  return (
    <div className="grid grid-cols-1 gap-8">
      <TripsView
        trips={trips}
        weather={weather}
        unit={temperatureUnitFor(profile, locale)}
        today={today}
        loyalty={{ united: profile.united?.number, marriott: profile.marriott?.number }}
      />
      <EmailImports link={gmail} log={log} outcome={outcome} />
    </div>
  );
}
