import { Trophy } from "lucide-react";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { FoldProvider } from "@/components/ui/fold";
import { SectionBoundary } from "@/components/ui/section-boundary";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireUser } from "@/features/auth/components/require-user";
import {
  commentators,
  injuries,
  lastNight,
  newEpisodes,
  newsDigest,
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
import { TodayMilestones } from "@/features/milestones/components/today-milestones";
import { SearchBox } from "@/features/players/components/search-box";
import { getProfile, temperatureUnitFor } from "@/features/profile/api";
import { InstallCard } from "@/features/pwa/components/install-app";
import { getPushState } from "@/features/push/api";
import { PushCard } from "@/features/push/components/push-controls";
import { MyDayStrip, WeatherChip, WeatherChipPlaceholder } from "@/features/today/components/my-day-strip";
import { ScoreboardList } from "@/features/today/components/scoreboard-list";
import { leagueTodayFetched, scoreRows } from "@/features/today/scoreboard";
import { TransactionsCard } from "@/features/transactions/components/transactions-card";
import { getTrips } from "@/features/trips/api";
import { getGameForecast } from "@/features/weather/api";
import type { TempUnit } from "@/features/weather/components/forecast-strip";
import { intlLocale, type Locale } from "@/i18n/config";
import { getLocale, getT } from "@/i18n/server";
import type { Translate } from "@/i18n/translator";
import { getTeams } from "@/lib/espn/client";
import type { Game } from "@/lib/nba/types";
import { cn } from "@/lib/cn";
import { foldedCards } from "@/lib/folded";
import { getTimeZone } from "@/lib/time-zone";
import { dateTimeFormat } from "@/lib/intl";

/**
 * Today, a daily brief: greeting, her day in a strip, then the brief (top stories, commentators' takes, injuries,
 * moves, last night's best, new episodes) beside a rail with the league's games and X's NBA trends. On phones it is one column, top
 * stories right under her day; the scoreboard moves up there while games are on. Everything in the brief is read
 * from Supabase, where a schedule keeps it (src/features/brief/ingest.ts).
 *
 * The first screen (her day, the top stories and the scoreboard) comes in as one piece, so nothing on it moves:
 * how tall her day is (a game, travel, or nothing) and whether the scoreboard goes above the top stories are only
 * known once they are read, and anything shown under them before that would jump. The cards further down come in
 * on their own, below the screen on phones, and the brief they read is started at once beside the rest.
 */
export default function TodayPage() {
  return (
    <div className="grid gap-5 sm:gap-6">
      <Suspense fallback={<GreetingSkeleton />}>
        <Greeting />
      </Suspense>
      <InstallCard />
      <Suspense fallback={<FirstScreenSkeleton />}>
        <RequireUser>{(user) => <FirstScreen userId={user.id} />}</RequireUser>
      </Suspense>
    </div>
  );
}

/** Her day with a game coming up (phones show only the game; wider screens what comes next too) and the brief. */
function FirstScreenSkeleton() {
  return (
    <>
      <Skeleton className="h-[260px] rounded-[var(--radius-card)] sm:h-52 lg:h-[312px]" />
      <div className="flex flex-col gap-5 sm:gap-6 lg:grid lg:grid-cols-12 lg:items-start">
        <div className="grid gap-5 sm:gap-6 lg:col-span-8">
          <Skeleton className="h-[28rem]" />
          <Skeleton className="h-96" />
        </div>
        <div className="grid gap-5 sm:gap-6 lg:col-span-4">
          <Skeleton className="h-64" />
          <Skeleton className="h-48" />
        </div>
      </div>
    </>
  );
}

async function FirstScreen({ userId }: { userId: string }) {
  const [tz, t, locale] = await Promise.all([getTimeZone(), getT(), getLocale()]);
  // Every card of the brief reads the stored brief (once per request): the top stories here, the rest below.
  const [myDay, board, stories, digest, times, folded] = await Promise.all([
    myDayData(userId, tz, locale),
    // Without it the scores card says so and asks again from the browser: the rest of Today still comes in.
    leagueTodayFetched(tz).catch((error: unknown) => {
      console.error("Today: reading ESPN's scoreboard failed", error);
      return { data: [] as Game[], fetchedAt: undefined };
    }),
    topStories(locale, 6),
    newsDigest(locale),
    updatedTimes(),
    foldedCards(),
  ]);
  const rows = scoreRows(board.data, tz, locale, t);
  // While games are on, the scoreboard comes first on phones.
  const live = rows.some((r) => r.state === "in");
  return (
    <>
      <MyDay data={myDay} locale={locale} t={t} />
      <div className="flex flex-col gap-5 sm:gap-6 lg:grid lg:grid-cols-12 lg:items-start">
        <div className="order-2 grid min-w-0 gap-5 sm:gap-6 lg:order-none lg:col-span-8">
          <TopStoriesCard
            stories={stories}
            digest={digest}
            updatedAt={times.newsStamp}
            locale={locale}
            t={t}
            folded={folded.has("top-stories")}
          />
          {/* A folded card comes in as short as its skeleton, so nothing below it moves. */}
          {/* Each card fails on its own (a slow ESPN, say), leaving the rest of Today in place. */}
          <SectionBoundary>
            <Suspense fallback={<CardSkeleton folded={folded.has("commentators")} className="h-96" />}>
              <Commentators />
            </Suspense>
          </SectionBoundary>
          <SectionBoundary>
            <Suspense fallback={<CardSkeleton folded={folded.has("injuries")} className="h-72" />}>
              <Injuries />
            </Suspense>
          </SectionBoundary>
          <SectionBoundary>
            <Suspense fallback={<CardSkeleton folded={folded.has("moves")} className="h-96" />}>
              <Moves />
            </Suspense>
          </SectionBoundary>
          <SectionBoundary>
            <Suspense fallback={<CardSkeleton folded={folded.has("last-night")} className="h-64" />}>
              <LastNight />
            </Suspense>
          </SectionBoundary>
          <SectionBoundary>
            <Suspense fallback={<CardSkeleton folded={folded.has("listen")} className="h-64" />}>
              <Listen />
            </Suspense>
          </SectionBoundary>
        </div>
        {/* A rail beside the brief from laptops up; on phones its cards take their own places in the column. */}
        <aside className="contents lg:sticky lg:top-6 lg:order-last lg:col-span-4 lg:grid lg:max-h-[calc(100dvh-3rem)] lg:min-w-0 lg:[scrollbar-width:thin] lg:grid-cols-[minmax(0,1fr)] lg:gap-6 lg:overflow-y-auto lg:overscroll-contain lg:rounded-[var(--radius-card)]">
          <FoldProvider id="scores" folded={folded.has("scores")} title={t("today.aroundLeague")}>
            <Card role="region" aria-label={t("today.aroundLeague")} className={live ? "order-1" : "order-3"}>
              <ScoreboardList
                initial={rows}
                fetchedAt={board.fetchedAt}
                unread={!board.fetchedAt}
                heading={{ title: t("today.aroundLeague"), icon: <Trophy className="size-4" /> }}
                compact
              />
            </Card>
          </FoldProvider>
          <SectionBoundary className="order-4">
            <Suspense fallback={<CardSkeleton folded={folded.has("x-trends")} className="order-4 h-48" />}>
              <XTrends />
            </Suspense>
          </SectionBoundary>
          <div className="order-5 empty:hidden">
            <SectionBoundary quiet>
              <Suspense fallback={null}>
                <Notifications />
              </Suspense>
            </SectionBoundary>
          </div>
          <div className="order-6">
            <SearchBox />
          </div>
        </aside>
      </div>
    </>
  );
}

/**
 * A card's place while it loads; when she left it folded, as tall as the folded card: its padding, the header
 * and its margin, and the line under it (src/components/ui/fold.tsx).
 */
function CardSkeleton({ folded, className }: { folded: boolean; className: string }) {
  return <Skeleton className={cn(className, folded && "h-[92px] sm:h-[100px]")} />;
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
  const hour = Number(dateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(now));
  const greeting =
    hour < 12 ? t("today.greetingMorning") : hour < 18 ? t("today.greetingAfternoon") : t("today.greetingEvening");
  const date = dateTimeFormat(intlLocale[locale], {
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
      {/* On phones always on a line of its own, so the header is as tall before and after it is read. */}
      <Suspense fallback={<span className="h-8 max-sm:basis-full" />}>
        <RequireUser>{() => <Freshness />}</RequireUser>
      </Suspense>
    </header>
  );
}

/** When the brief was read, and the refresh it starts on open when that was more than five minutes ago. */
async function Freshness() {
  const [times, tz] = await Promise.all([updatedTimes(), getTimeZone()]);
  // On phones its line starts at the page's edge, the button first, so a longer label never moves the button.
  return (
    <BriefFreshness
      updatedAt={times.news}
      timeZone={tz}
      className="max-sm:basis-full max-sm:flex-row-reverse max-sm:justify-end max-sm:[&>button]:-ml-2 max-sm:[&>span]:text-left"
    />
  );
}

/** What her day shows, without the weather (read after, see `MyDay`). */
async function myDayData(userId: string, tz: string, locale: Locale) {
  const now = new Date();
  const today = dayIn(now.toISOString(), tz);
  const inTwoWeeks = dayIn(new Date(now.getTime() + 14 * 86_400_000).toISOString(), tz);
  const reading = getProfile(userId);
  const [profile, teams, trips, { items: upcoming, games, changesFailed }] = await Promise.all([
    reading,
    getTeams(),
    getTrips(),
    reading.then((p) =>
      getCalendar(today, inTwoWeeks, { home: p.home, holidays: (["us", "cn"] as const).filter((r) => p.holidays[r]) }),
    ),
  ]);
  const nextGame = splitGames(games, now).upcoming[0];
  const travelToday = upcoming.filter((i) => i.travel && i.day === today);
  return {
    today,
    teams,
    trips,
    games,
    nextGame,
    travelToday,
    upcoming: upcoming.filter((i) => i.key !== `game-${nextGame?.id}` && !travelToday.includes(i)).slice(0, 3),
    unit: temperatureUnitFor(profile, locale),
    changesFailed,
  };
}

/**
 * Her day. The next game's weather comes from a forecast that may not be cached yet, so it streams into a chip of
 * its own, the same size loaded or not: the strip's height is known without it.
 */
function MyDay({ data, locale, t }: { data: Awaited<ReturnType<typeof myDayData>>; locale: Locale; t: Translate }) {
  const { nextGame, today } = data;
  return (
    <MyDayStrip
      game={nextGame}
      weather={
        nextGame && (
          <SectionBoundary quiet>
            <Suspense fallback={<WeatherChipPlaceholder />}>
              <GameWeather game={nextGame} unit={data.unit} />
            </Suspense>
          </SectionBoundary>
        )
      }
      milestones={
        nextGame && (
          // Read by the strip itself once Today is in the browser: Today's response never waits on ESPN for it.
          <TodayMilestones gameId={nextGame.id} />
        )
      }
      travel={data.travelToday}
      trips={data.trips}
      upcoming={data.upcoming}
      today={today}
      changesFailed={data.changesFailed}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <AddEventButton defaultDay={today} />
          <GamePicker teams={data.teams} myGames={data.games} />
        </div>
      }
      locale={locale}
      t={t}
    />
  );
}

/** The forecast for the game's day where it is played; nothing when there is none. */
async function GameWeather({ game, unit }: { game: Game; unit: TempUnit }) {
  const forecast = await getGameForecast(game);
  const day = forecast?.days.find((d) => d.date === dayIn(game.date, forecast.timezone));
  return day ? <WeatherChip weather={day} unit={unit} /> : null;
}

/** What the commentators said, once the takes job has run (hidden until it is set up). */
async function Commentators() {
  const [t, locale, times, folded] = await Promise.all([getT(), getLocale(), updatedTimes(), foldedCards()]);
  const view = await commentators(locale, { days: 4, people: 4, perPerson: 2 });
  if (!view.groups.length && !times.takesStamp) return null;
  return (
    <CommentatorsCard
      view={view}
      updatedAt={times.takesStamp}
      locale={locale}
      t={t}
      folded={folded.has("commentators")}
    />
  );
}

/** Her games' injuries and the league's latest changes; the whole list is /injuries. */
async function Injuries() {
  const tz = await getTimeZone();
  const [t, locale, teams, times, folded] = await Promise.all([
    getT(),
    getLocale(),
    getTeams(),
    updatedTimes(),
    foldedCards(),
  ]);
  const view = await injuries(locale, tz);
  return (
    <InjuriesCard
      view={view}
      teams={new Map(teams.map((x) => [x.id, x]))}
      updatedAt={times.newsStamp}
      timeZone={tz}
      locale={locale}
      t={t}
      folded={folded.has("injuries")}
    />
  );
}

async function Moves() {
  const [t, folded] = await Promise.all([getT(), foldedCards()]);
  return <TransactionsCard id="moves" days={14} shown={5} title={t("brief.moves")} folded={folded.has("moves")} />;
}

async function LastNight() {
  const [t, locale, teams, times, folded] = await Promise.all([
    getT(),
    getLocale(),
    getTeams(),
    updatedTimes(),
    foldedCards(),
  ]);
  const list = await lastNight(locale, 6);
  return (
    <LastNightCard
      list={list}
      teams={new Map(teams.map((x) => [x.id, x]))}
      updatedAt={times.newsStamp}
      locale={locale}
      t={t}
      folded={folded.has("last-night")}
    />
  );
}

async function Listen() {
  const [t, locale, times, folded] = await Promise.all([getT(), getLocale(), updatedTimes(), foldedCards()]);
  return (
    <ListenCard
      episodes={await newEpisodes(6)}
      updatedAt={times.mediaStamp}
      locale={locale}
      t={t}
      folded={folded.has("listen")}
    />
  );
}

/** Notifications on or off for this device (the settings are on the profile). */
async function Notifications() {
  return <PushCard state={await getPushState()} />;
}

async function XTrends() {
  const [t, locale, folded] = await Promise.all([getT(), getLocale(), foldedCards()]);
  return (
    <div className="order-4">
      <XTrendsCard view={await xTrends(locale)} locale={locale} t={t} folded={folded.has("x-trends")} />
    </div>
  );
}
