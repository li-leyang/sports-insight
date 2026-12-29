import { CalendarClock, Luggage, Trophy } from "lucide-react";
import { Suspense } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireUser } from "@/features/auth/components/require-user";
import { getCalendar } from "@/features/calendar/api";
import { AddEventButton } from "@/features/calendar/components/add-event-button";
import { GamePicker } from "@/features/calendar/components/game-picker";
import { dayIn } from "@/features/calendar/model";
import { splitGames } from "@/features/games/time";
import { SearchBox } from "@/features/players/components/search-box";
import { buildSearchIndex } from "@/features/players/search-index";
import { getProfile, temperatureUnitFor } from "@/features/profile/api";
import { InstallCard } from "@/features/pwa/components/install-app";
import { NextGameCard } from "@/features/today/components/next-game-card";
import { ScoreboardList } from "@/features/today/components/scoreboard-list";
import { leagueToday, scoreRows } from "@/features/today/scoreboard";
import { TravelToday } from "@/features/today/components/travel-today";
import { UpcomingList } from "@/features/today/components/upcoming-list";
import { TransactionsCard } from "@/features/transactions/components/transactions-card";
import { getTrips } from "@/features/trips/api";
import { getGameForecast } from "@/features/weather/api";
import { intlLocale } from "@/i18n/config";
import { getLocale, getT } from "@/i18n/server";
import { getAllPlayers, getTeams } from "@/lib/espn/client";
import { getTimeZone } from "@/lib/time-zone";

export default function TodayPage() {
  return (
    <div className="grid gap-6">
      <Suspense fallback={<Skeleton className="h-20 w-72" />}>
        <Greeting />
      </Suspense>
      <InstallCard />
      <Suspense fallback={<Skeleton className="h-16 rounded-full" />}>
        <QuickSearch />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-96 rounded-[2rem]" />}>
        <RequireUser>{(user) => <MyDay userId={user.id} />}</RequireUser>
      </Suspense>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <AroundTheLeague />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <TransactionsCard days={14} />
      </Suspense>
    </div>
  );
}

async function Greeting() {
  const [t, locale, tz] = await Promise.all([getT(), getLocale(), getTimeZone()]);
  const now = new Date();
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(now),
  );
  const greeting =
    hour < 12 ? t("today.greetingMorning") : hour < 18 ? t("today.greetingAfternoon") : t("today.greetingEvening");
  const date = new Intl.DateTimeFormat(intlLocale[locale], {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: tz,
  }).format(now);
  return (
    <header>
      <p className="text-white/55">{date}</p>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
        {greeting}
        <span className="text-gradient">.</span>
      </h1>
    </header>
  );
}

async function QuickSearch() {
  const [players, teams, locale] = await Promise.all([getAllPlayers(), getTeams(), getLocale()]);
  return <SearchBox entries={buildSearchIndex(players, teams, locale)} />;
}

async function MyDay({ userId }: { userId: string }) {
  const [profile, teams, trips, tz, t, locale] = await Promise.all([
    getProfile(userId),
    getTeams(),
    getTrips(),
    getTimeZone(),
    getT(),
    getLocale(),
  ]);
  const now = new Date();
  const today = dayIn(now.toISOString(), tz);
  const inTwoWeeks = dayIn(new Date(now.getTime() + 14 * 86_400_000).toISOString(), tz);
  const { items: upcoming, games } = await getCalendar(today, inTwoWeeks, {
    home: profile.home,
    holidays: (["us", "cn"] as const).filter((r) => profile.holidays[r]),
  });
  const picker = (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <AddEventButton defaultDay={today} />
      <GamePicker teams={teams} myGames={games} />
    </div>
  );
  const nextGame = splitGames(games, now).upcoming[0];
  const travelToday = upcoming.filter((i) => i.travel && i.day === today);
  const forecast = nextGame ? await getGameForecast(nextGame) : undefined;
  const gameDay =
    nextGame && forecast ? forecast.days.find((d) => d.date === dayIn(nextGame.date, forecast.timezone)) : undefined;

  return (
    <div className="grid gap-6">
      {nextGame ? (
        <NextGameCard
          game={nextGame}
          weather={gameDay}
          unit={temperatureUnitFor(profile, locale)}
          locale={locale}
          t={t}
          action={picker}
        />
      ) : (
        <Card>
          <EmptyState
            icon={<Trophy />}
            title={t("today.noNextGame")}
            body={t("today.noNextGameBody")}
            action={picker}
          />
        </Card>
      )}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("today.travelToday")} icon={<Luggage className="size-4" />} />
          <TravelToday travel={travelToday} trips={trips} today={today} locale={locale} t={t} />
        </Card>
        <Card>
          <CardHeader title={t("today.upcoming")} icon={<CalendarClock className="size-4" />} />
          <UpcomingList
            items={upcoming.filter((i) => i.key !== `game-${nextGame?.id}` && !travelToday.includes(i)).slice(0, 6)}
          />
        </Card>
      </div>
    </div>
  );
}

/** The league's games on the reader's day, in their time zone; live scores keep moving on the page. */
async function AroundTheLeague() {
  const tz = await getTimeZone(); // request time, so the clock can be read
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const rows = scoreRows(await leagueToday(tz), tz, locale, t);
  return (
    <Card role="region" aria-label={t("today.aroundLeague")}>
      <CardHeader title={t("today.aroundLeague")} icon={<Trophy className="size-4" />} />
      <ScoreboardList initial={rows} />
    </Card>
  );
}
