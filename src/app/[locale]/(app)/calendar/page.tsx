import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireUser } from "@/features/auth/components/require-user";
import { getCalendar, getStayWeather, getTravelWeather, type StayWeather } from "@/features/calendar/api";
import { CalendarView } from "@/features/calendar/components/calendar-view";
import { ChangesUnavailable } from "@/features/calendar/components/changes-unavailable";
import { AddEventRequestButton, CalendarRequests } from "@/features/calendar/components/calendar-requests";
import { GamePicker } from "@/features/calendar/components/game-picker";
import { dayIn, monthRange } from "@/features/calendar/model";
import { getMyGameRefs, getMyGames } from "@/features/calendar/my-games";
import { getWeatherAlerts } from "@/features/calendar/weather-alerts";
import { getProfile, temperatureUnitFor } from "@/features/profile/api";
import { leagueToday, scoreRows, type ScoreRow } from "@/features/today/scoreboard";
import { getTrips } from "@/features/trips/api";
import { getLocale, getT } from "@/i18n/server";
import { getTeams } from "@/lib/espn/client";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("calendar.title") };
}

export default async function CalendarPage({ searchParams }: PageProps<"/[locale]/calendar">) {
  const t = await getT();
  return (
    // The header's Add event opens the calendar's own form, which checks her plans for clashes.
    <CalendarRequests>
      <PageHeader
        title={t("calendar.title")}
        subtitle={t("calendar.subtitle")}
        action={
          <Suspense fallback={<Skeleton className="h-11 w-36 rounded-full" />}>
            <RequireUser>{() => <Picker />}</RequireUser>
          </Suspense>
        }
      />
      <Suspense fallback={<Skeleton className="h-[560px]" />}>
        <RequireUser>{(user) => <CalendarContent userId={user.id} searchParams={searchParams} />}</RequireUser>
      </Suspense>
    </CalendarRequests>
  );
}

/** Adding to the calendar: events of her own and games she covers (trips: a day's Add, or Trips). */
async function Picker() {
  const tz = await getTimeZone(); // request time, so the clock can be read
  const [teams, games] = await Promise.all([getTeams(), getMyGames()]);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <AddEventRequestButton defaultDay={dayIn(new Date().toISOString(), tz)} />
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
  const [{ month: monthParam, day: dayParam }, profile, tz, locale, trips] = await Promise.all([
    searchParams,
    getProfile(userId),
    getTimeZone(),
    getLocale(),
    getTrips(),
  ]);
  const today = dayIn(new Date().toISOString(), tz);
  const month = typeof monthParam === "string" && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : today.slice(0, 7);
  const { from, to } = monthRange(month);
  const [{ items, stays, stops, plan, changesFailed }, teams, scores, refs, t] = await Promise.all([
    getCalendar(from, to, {
      home: profile.home,
      holidays: ["us", "cn"],
      teams: profile.calendarTeams,
      trips,
      withPlan: true,
    }),
    getTeams(),
    // Today's games as the scoreboard has them, live scores included; only a month with today needs them.
    today.startsWith(month)
      ? leagueToday(tz)
          .then(async (games) => scoreRows(games, tz, locale, await getT()))
          .catch((): ScoreRow[] => [])
      : Promise.resolve<ScoreRow[]>([]),
    getMyGameRefs(),
    getT(),
  ]);
  const myTeams = Object.fromEntries(refs.map((r) => [r.gameId, r.teamId]));
  const [weather, travelWeather, weatherAlerts] = await Promise.all([
    Promise.all(stays.map(async (s) => [s.id, await getStayWeather(s, today)] as const)).then(
      (entries): Record<string, StayWeather> => Object.fromEntries(entries),
    ),
    getTravelWeather(items, profile.home, today),
    getWeatherAlerts({ stays, stops, trips, today }),
  ]);
  const openDay = typeof dayParam === "string" && dayParam.startsWith(month) ? dayParam : undefined;
  return (
    <>
      {changesFailed && <ChangesUnavailable t={t} className="mb-4" />}
      <CalendarView
        key={month}
        items={items}
        month={month}
        today={today}
        stays={stays}
        weather={weather}
        travelWeather={travelWeather}
        weatherAlerts={weatherAlerts}
        openDay={openDay}
        trips={trips}
        plan={plan}
        homeCity={profile.home.name}
        scores={scores}
        myTeams={myTeams}
        unit={temperatureUnitFor(profile, locale)}
        holidays={profile.holidays}
        teams={teams}
        followed={profile.calendarTeams}
      />
    </>
  );
}
