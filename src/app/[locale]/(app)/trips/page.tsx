import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireUser } from "@/features/auth/components/require-user";
import { dayIn } from "@/features/calendar/model";
import { getProfile, temperatureUnitFor } from "@/features/profile/api";
import { getTrips } from "@/features/trips/api";
import { TripsView } from "@/features/trips/components/trips-view";
import { daysBetween, getCityForecast } from "@/features/weather/api";
import { getLocale, getT } from "@/i18n/server";
import type { DayForecast } from "@/lib/open-meteo/types";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("trips.title") };
}

export default async function TripsPage() {
  const t = await getT();
  return (
    // The header lives in TripsView, so the "New trip" button can sit beside the title.
    <Suspense
      fallback={
        <>
          <PageHeader title={t("trips.title")} />
          <Skeleton className="h-96" />
        </>
      }
    >
      <RequireUser>{(user) => <TripsContent userId={user.id} />}</RequireUser>
    </Suspense>
  );
}

async function TripsContent({ userId }: { userId: string }) {
  const [trips, profile, tz, locale] = await Promise.all([getTrips(), getProfile(userId), getTimeZone(), getLocale()]);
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
    <TripsView
      trips={trips}
      weather={weather}
      unit={temperatureUnitFor(profile, locale)}
      today={today}
      loyalty={{ united: profile.united?.number, marriott: profile.marriott?.number }}
    />
  );
}
