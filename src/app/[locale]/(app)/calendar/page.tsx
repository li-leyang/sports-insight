import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireUser } from "@/features/auth/components/require-user";
import { getCalendar, getStayWeather, type StayWeather } from "@/features/calendar/api";
import { CalendarView } from "@/features/calendar/components/calendar-view";
import { AddEventButton } from "@/features/calendar/components/add-event-button";
import { GamePicker } from "@/features/calendar/components/game-picker";
import { dayIn, monthRange } from "@/features/calendar/model";
import { getMyGames } from "@/features/calendar/my-games";
import { getProfile, temperatureUnitFor } from "@/features/profile/api";
import { getLocale, getT } from "@/i18n/server";
import { getTeams } from "@/lib/espn/client";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("calendar.title") };
}

export default async function CalendarPage({ searchParams }: PageProps<"/[locale]/calendar">) {
  const t = await getT();
  return (
    <>
      <PageHeader
        title={t("calendar.title")}
        action={
          <Suspense fallback={<Skeleton className="h-11 w-36 rounded-full" />}>
            <RequireUser>{() => <Picker />}</RequireUser>
          </Suspense>
        }
      />
      <Suspense fallback={<Skeleton className="h-[560px]" />}>
        <RequireUser>{(user) => <CalendarContent userId={user.id} searchParams={searchParams} />}</RequireUser>
      </Suspense>
    </>
  );
}

/** Adding to the calendar: events of her own, and games she covers. */
async function Picker() {
  const tz = await getTimeZone(); // request time, so the clock can be read
  const [teams, games] = await Promise.all([getTeams(), getMyGames()]);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <AddEventButton defaultDay={dayIn(new Date().toISOString(), tz)} />
      <GamePicker teams={teams} myGames={games} />
    </div>
  );
}

async function CalendarContent({
  userId,
  searchParams,
}: {
  userId: string;
  searchParams: PageProps<"/[locale]/calendar">["searchParams"];
}) {
  const [{ month: monthParam }, profile, tz, locale] = await Promise.all([
    searchParams,
    getProfile(userId),
    getTimeZone(),
    getLocale(),
  ]);
  const today = dayIn(new Date().toISOString(), tz);
  const month = typeof monthParam === "string" && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : today.slice(0, 7);
  const { from, to } = monthRange(month);
  const [{ items, stays }, teams] = await Promise.all([
    getCalendar(from, to, { home: profile.home, holidays: ["us", "cn"], teams: profile.calendarTeams }),
    getTeams(),
  ]);
  const weather: Record<string, StayWeather> = Object.fromEntries(
    await Promise.all(stays.map(async (s) => [s.id, await getStayWeather(s, today)] as const)),
  );
  return (
    <CalendarView
      key={month}
      items={items}
      month={month}
      today={today}
      stays={stays}
      weather={weather}
      unit={temperatureUnitFor(profile, locale)}
      holidays={profile.holidays}
      teams={teams}
      followed={profile.calendarTeams}
    />
  );
}
