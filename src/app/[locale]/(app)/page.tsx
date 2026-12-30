import { Trophy } from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireUser } from "@/features/auth/components/require-user";
import {
  commentators,
  injuries,
  lastNight,
  newEpisodes,
  topStories,
  updatedTimes,
  xTrends,
} from "@/features/brief/api";
import {
  InjuriesCard,
  LastNightCard,
  ListenCard,
  TopStoriesCard,
  XTrendsCard,
} from "@/features/brief/components/brief-cards";
import { BriefFreshness } from "@/features/brief/components/brief-freshness";
import { CommentatorsCard } from "@/features/brief/components/commentators-card";
import { getCalendar } from "@/features/calendar/api";
import { AddEventButton } from "@/features/calendar/components/add-event-button";
import { GamePicker } from "@/features/calendar/components/game-picker";
import { dayIn } from "@/features/calendar/model";
import { splitGames } from "@/features/games/time";
import { SearchBox } from "@/features/players/components/search-box";
import { getProfile, temperatureUnitFor } from "@/features/profile/api";
import { InstallCard } from "@/features/pwa/components/install-app";
import { getPushState } from "@/features/push/api";
import { PushCard } from "@/features/push/components/push-controls";
import { MyDayStrip } from "@/features/today/components/my-day-strip";
import { ScoreboardList } from "@/features/today/components/scoreboard-list";
import { leagueToday, leagueTodayFetched, scoreRows } from "@/features/today/scoreboard";
import { TransactionsCard } from "@/features/transactions/components/transactions-card";
import { getTrips } from "@/features/trips/api";
import { getGameForecast } from "@/features/weather/api";
import { intlLocale } from "@/i18n/config";
import { getLocale, getT } from "@/i18n/server";
import { getTeams } from "@/lib/espn/client";
import { getTimeZone } from "@/lib/time-zone";

/**
 * Today, a daily brief: greeting, her day in a strip, then the brief (top stories, commentators' takes, injuries,
 * moves, last night's best, new episodes) beside a rail with the league's games and X's NBA trends. On phones it is one column, top
 * stories right under her day; the scoreboard moves up there while games are on. Everything in the brief is read
 * from Supabase, where a schedule keeps it (src/features/brief/ingest.ts).
 */
export default function TodayPage() {
  return (
    <div className="grid gap-5 sm:gap-6">
      <Suspense fallback={<GreetingSkeleton />}>
        <Greeting />
      </Suspense>
      <InstallCard />
      {/* As tall as her day with a game coming up (phones show only the game; wider screens what comes next too). */}
      <Suspense fallback={<Skeleton className="h-[260px] rounded-[var(--radius-card)] sm:h-52 lg:h-[312px]" />}>
        <RequireUser>{(user) => <MyDay userId={user.id} />}</RequireUser>
      </Suspense>
      <div className="flex flex-col gap-5 sm:gap-6 lg:grid lg:grid-cols-12 lg:items-start">
        <div className="order-2 grid min-w-0 gap-5 sm:gap-6 lg:order-none lg:col-span-8">
          <Suspense fallback={<Skeleton className="h-[28rem]" />}>
            <TopStories />
          </Suspense>
          <Suspense fallback={<Skeleton className="h-96" />}>
            <Commentators />
          </Suspense>
          <Suspense fallback={<Skeleton className="h-72" />}>
            <Injuries />
          </Suspense>
          <Suspense fallback={<Skeleton className="h-96" />}>
            <Moves />
          </Suspense>
          <Suspense fallback={<Skeleton className="h-64" />}>
            <LastNight />
          </Suspense>
          <Suspense fallback={<Skeleton className="h-64" />}>
            <Listen />
          </Suspense>
        </div>
        {/* A rail beside the brief from laptops up; on phones its cards take their own places in the column. */}
        <aside className="contents lg:sticky lg:top-6 lg:order-last lg:col-span-4 lg:grid lg:max-h-[calc(100dvh-3rem)] lg:min-w-0 lg:[scrollbar-width:thin] lg:grid-cols-[minmax(0,1fr)] lg:gap-6 lg:overflow-y-auto lg:overscroll-contain lg:rounded-[var(--radius-card)]">
          <Suspense fallback={<Skeleton className="order-3 h-64" />}>
            <AroundTheLeague />
          </Suspense>
          <Suspense fallback={<Skeleton className="order-4 h-48" />}>
            <XTrends />
          </Suspense>
          <Suspense fallback={null}>
            <RequireUser>
              {() => (
                <div className="order-5 empty:hidden">
                  <Notifications />
                </div>
              )}
            </RequireUser>
          </Suspense>
          <div className="order-6">
            <SearchBox />
          </div>
        </aside>
      </div>
    </div>
  );
}

/** The date and greeting lines, as tall as the header (on phones the freshness stamp wraps below them). */
function GreetingSkeleton() {
  return (
    <div aria-hidden className="h-24 sm:h-16">
      <Skeleton className="mt-0.5 h-5 w-44" />
      <Skeleton className="mt-2 h-8 w-64 sm:h-9" />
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
    <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <div>
        <p className="text-white/55">{date}</p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {greeting}
          <span className="text-gradient">.</span>
        </h1>
      </div>
      <Suspense fallback={<span className="h-8" />}>
        <RequireUser>{() => <Freshness />}</RequireUser>
      </Suspense>
    </header>
  );
}

/** When the brief was read, and the refresh it starts on open when that was more than five minutes ago. */
async function Freshness() {
  const times = await updatedTimes();
  return <BriefFreshness updatedAt={times.news} />;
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
  const nextGame = splitGames(games, now).upcoming[0];
  const travelToday = upcoming.filter((i) => i.travel && i.day === today);
  const forecast = nextGame ? await getGameForecast(nextGame) : undefined;
  const gameDay =
    nextGame && forecast ? forecast.days.find((d) => d.date === dayIn(nextGame.date, forecast.timezone)) : undefined;
  return (
    <MyDayStrip
      game={nextGame}
      weather={gameDay}
      unit={temperatureUnitFor(profile, locale)}
      travel={travelToday}
      trips={trips}
      upcoming={upcoming.filter((i) => i.key !== `game-${nextGame?.id}` && !travelToday.includes(i)).slice(0, 3)}
      today={today}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <AddEventButton defaultDay={today} />
          <GamePicker teams={teams} myGames={games} />
        </div>
      }
      locale={locale}
      t={t}
    />
  );
}

async function TopStories() {
  await connection(); // ranks decay with the time
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const [stories, times] = await Promise.all([topStories(locale, 6), updatedTimes()]);
  return <TopStoriesCard stories={stories} updatedAt={times.newsStamp} locale={locale} t={t} />;
}

/** What the commentators said, once the takes job has run (hidden until it is set up). */
async function Commentators() {
  const [t, locale, times] = await Promise.all([getT(), getLocale(), updatedTimes()]);
  const view = await commentators(locale, { days: 4, people: 4, perPerson: 2 });
  if (!view.groups.length && !times.takesStamp) return null;
  return <CommentatorsCard view={view} updatedAt={times.takesStamp} locale={locale} t={t} />;
}

async function Injuries() {
  const tz = await getTimeZone();
  const [t, locale, teams, games, times] = await Promise.all([
    getT(),
    getLocale(),
    getTeams(),
    leagueToday(tz),
    updatedTimes(),
  ]);
  const tonight = games
    .filter((g) => g.state !== "post")
    .map((g) => ({ id: g.id, teams: [g.away.team.id, g.home.team.id] as [string, string] }));
  const view = await injuries(locale, tonight);
  return (
    <InjuriesCard
      view={view}
      slateOver={games.length > 0 && tonight.length === 0}
      teams={new Map(teams.map((x) => [x.id, x]))}
      updatedAt={times.newsStamp}
      locale={locale}
      t={t}
    />
  );
}

async function Moves() {
  const t = await getT();
  return <TransactionsCard days={14} shown={5} title={t("brief.moves")} />;
}

async function LastNight() {
  const [t, locale, teams, times] = await Promise.all([getT(), getLocale(), getTeams(), updatedTimes()]);
  const list = await lastNight(locale, 6);
  return (
    <LastNightCard
      list={list}
      teams={new Map(teams.map((x) => [x.id, x]))}
      updatedAt={times.newsStamp}
      locale={locale}
      t={t}
    />
  );
}

async function Listen() {
  const [t, locale, times] = await Promise.all([getT(), getLocale(), updatedTimes()]);
  return <ListenCard episodes={await newEpisodes(6)} updatedAt={times.mediaStamp} locale={locale} t={t} />;
}

/** Notifications on or off for this device (the settings are on the profile). */
async function Notifications() {
  return <PushCard state={await getPushState()} />;
}

async function XTrends() {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  return (
    <div className="order-4">
      <XTrendsCard view={await xTrends(locale)} locale={locale} t={t} />
    </div>
  );
}

/** The league's games on the reader's day, in their time zone; live scores keep moving on the page. */
async function AroundTheLeague() {
  const tz = await getTimeZone(); // request time, so the clock can be read
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const board = await leagueTodayFetched(tz);
  const rows = scoreRows(board.data, tz, locale, t);
  // While games are on, the scoreboard comes first on phones.
  const live = rows.some((r) => r.state === "in");
  return (
    <Card role="region" aria-label={t("today.aroundLeague")} className={live ? "order-1" : "order-3"}>
      <ScoreboardList
        initial={rows}
        fetchedAt={board.fetchedAt}
        heading={{ title: t("today.aroundLeague"), icon: <Trophy className="size-4" /> }}
        compact
      />
    </Card>
  );
}
