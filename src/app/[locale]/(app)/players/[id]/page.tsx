import {
  BarChart3,
  CalendarRange,
  Route,
  Sigma,
  ExternalLink,
  History,
  Lightbulb,
  Newspaper,
  SplitSquareHorizontal,
  Trophy,
  UserRound,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PlayerReports } from "@/features/brief/components/player-reports";
import { TakesAbout } from "@/features/brief/components/takes-about";
import { PlayerNotesCard } from "@/features/player-notes/components/player-notes-card";
import { allTimePlayer, careerYears, formerPlayerWiki } from "@/features/players/all-time";
import { BioList } from "@/features/players/components/bio-list";
import { careerPath, currentStint, draftTeamId, seasonOf, type Stint } from "@/features/players/career-path";
import { joinedText, teamNamer } from "@/features/players/career-text";
import { CareerPath } from "@/features/players/components/career-path";
import { CareerHighTiles, CareerStatsTables } from "@/features/players/components/career-stats";
import { CareerTiles } from "@/features/players/components/career-tiles";
import { playerMoves } from "@/features/transactions/api";
import { ContractDetails } from "@/features/players/components/contract-card";
import { playerSalaries } from "@/features/salaries/api";
import { HonorsList } from "@/features/players/components/honors-list";
import { NewsList } from "@/features/players/components/news-list";
import { PlayerHero } from "@/features/players/components/player-hero";
import { ProfileCard } from "@/features/players/components/profile-card";
import { RecentGames } from "@/features/players/components/recent-games";
import { SeasonTable } from "@/features/players/components/season-table";
import { SplitTables } from "@/features/players/components/split-tables";
import { StatTiles } from "@/features/players/components/stat-tiles";
import { playerHonors, wikipediaHonors } from "@/features/players/honors";
import { playerName } from "@/i18n/player-names";
import { getLocale, getT } from "@/i18n/server";
import {
  getAllPlayers,
  getCareerHighsFetched,
  getPlayer,
  getPlayerCareerFetched,
  getPlayerFetched,
  getTeamSchedule,
  getTeams,
} from "@/lib/espn/client";
import { oldest } from "@/lib/freshness";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import type { PlayerDetail, StatLine, Team } from "@/lib/nba/types";
import type { Locale } from "@/i18n/config";
import type { Translate } from "@/i18n/translator";
import { dayIn } from "@/features/calendar/model";
import { isSeasonPart, playerWindowStats, type SeasonPart } from "@/features/stats/api";
import { PlayerWindowCard } from "@/features/stats/components/player-window-card";
import { isWindow, type StatWindow } from "@/features/stats/model";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata({ params }: PageProps<"/[locale]/players/[id]">): Promise<Metadata> {
  const { id } = await params;
  const [player, locale] = await Promise.all([getPlayer(id), getLocale()]);
  return player ? { title: playerName(player, locale) } : {};
}

export default function PlayerPage({ params, searchParams }: PageProps<"/[locale]/players/[id]">) {
  return (
    <Suspense fallback={<PlayerSkeleton />}>
      <PlayerContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PlayerContent({
  params,
  searchParams,
}: Pick<PageProps<"/[locale]/players/[id]">, "params" | "searchParams">) {
  const { id } = await params;
  const query = Object.fromEntries(
    Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]),
  );
  const part = isSeasonPart(query.part) ? query.part : "regular";
  const window = isWindow(query.last) ? query.last : "season";
  // The schedule needs his team. The league's rosters (in the shared cache, kept warm by the brief's schedule)
  // usually know it, so it is read alongside him instead of after; a team they don't know yet is read after.
  const early = getAllPlayers()
    .then((all) => all.find((p) => p.id === id)?.teamId)
    .then(async (team) => (team ? { team, games: await getTeamSchedule(team) } : undefined))
    .catch(() => undefined);
  const today = getTimeZone().then((tz) => dayIn(new Date().toISOString(), tz));
  const [read, teams, salaries, wikiHonors, locale, t] = await Promise.all([
    getPlayerFetched(id),
    getTeams(),
    today.then((day) => playerSalaries(id, day)),
    wikipediaHonors(),
    getLocale(),
    getT(),
  ]);
  const player = read.data;
  if (!player) notFound();
  const espn = t("sources.espn");
  // A former player's page is kept for weeks: his numbers no longer change.
  const playerCadence = player.active ? "hours" : "final";
  const known = await early;
  const schedule = !player.teamId
    ? []
    : known?.team === player.teamId
      ? known.games
      : await getTeamSchedule(player.teamId);
  const nextGame = schedule.find((g) => g.state !== "post");
  const nextOpponent = nextGame && (nextGame.home.team.id === player.teamId ? nextGame.away : nextGame.home).team.id;
  const opponents = new Map(teams.map((team) => [team.id, team]));
  const honors = playerHonors(player.id, player.awards, wikiHonors.data);
  const former = !player.active;
  const wiki = former ? formerPlayerWiki(player.id) : undefined;
  const listed = allTimePlayer(player.id);
  const lastSeason = player.seasons.at(-1)?.seasonYear;
  const years = former
    ? careerYears({
        from: wiki?.from ?? listed?.from ?? player.seasons[0]?.seasonYear,
        to: wiki?.to ?? listed?.to ?? lastSeason,
      })
    : undefined;
  // ESPN often has no draft for former players; their Wikipedia infobox does.
  const shown =
    wiki?.draft?.round && wiki.draft.pick && player.draft?.kind !== "pick"
      ? {
          ...player,
          draft: {
            kind: "pick" as const,
            year: wiki.draft.year,
            round: wiki.draft.round,
            pick: wiki.draft.pick,
            team: wiki.draft.team,
          },
        }
      : // ESPN reports "undrafted" when it simply has no draft; don't claim that for a former player.
        former && player.draft?.kind === "undrafted" && !wiki?.draft
        ? { ...player, draft: undefined }
        : player;

  // His teams and moves, read alongside the rest of the page: the bio's "Joined" line and the Teams card wait for it.
  const path = today
    .then((day) => pathOf(player, teams, day))
    .catch((error: unknown) => {
      console.error(error);
      return undefined;
    });
  const bioCard = (joined?: string) => (
    <Card>
      <CardHeader title={t("player.bio")} icon={<UserRound className="size-4" />} />
      <BioList player={shown} joined={joined} locale={locale} t={t} />
    </Card>
  );
  const bio = player.active ? (
    <Suspense fallback={bioCard()}>
      <BioWithJoined path={path} teams={teams} locale={locale} t={t} render={bioCard} />
    </Suspense>
  ) : (
    bioCard()
  );

  return (
    <div className="grid grid-cols-1 gap-6">
      <PlayerHero
        player={player}
        former={former ? { years, teams: wiki?.teams ?? [] } : undefined}
        locale={locale}
        t={t}
        updated={<FreshnessStamp at={read.fetchedAt} cadence={playerCadence} source={espn} className="text-white/55" />}
      />

      {player.latestNote && (
        <Card className="border-l-4 border-gold-400/70">
          <CardHeader
            title={t("player.latestNote")}
            icon={<Lightbulb className="size-4 text-gold-400" />}
            className="mb-2"
          />
          <p className="text-lg font-semibold">{player.latestNote.headline}</p>
          {player.latestNote.story && <p className="mt-2 leading-relaxed text-white/65">{player.latestNote.story}</p>}
        </Card>
      )}

      {/* Two columns of about equal height: the stats and bio, then the profile (or bio) and contract. */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="grid gap-6">
          {former ? (
            <Card>
              <CardHeader title={t("player.careerStats")} icon={<BarChart3 className="size-4" />} />
              <CareerTiles
                averages={player.careerAverages}
                totals={player.careerTotals && trustedTotals(player.careerTotals, player.seasons[0]?.seasonYear)}
                wiki={wiki}
                locale={locale}
                t={t}
              />
            </Card>
          ) : (
            <Suspense
              fallback={
                <Card>
                  <CardHeader
                    title={player.seasonLabel ?? t("player.thisSeason")}
                    icon={<BarChart3 className="size-4" />}
                  />
                  <StatTiles season={player.season} career={player.career} t={t} />
                </Card>
              }
            >
              <PlayerWindow player={player} part={part} window={window} query={query} t={t} />
            </Suspense>
          )}
          {!former && bio}
        </div>
        <div className="grid gap-6">
          {!former && (
            <Suspense fallback={<Skeleton className="h-[34rem]" />}>
              <ProfileCard player={player} locale={locale} t={t} />
            </Suspense>
          )}
          {former && bio}
          {(!former || salaries.seasons.length > 0) && (
            <Card>
              <CardHeader
                title={t("player.contract")}
                icon={<Wallet className="size-4" />}
                action={
                  salaries.sources.list && (
                    <FreshnessStamp
                      at={salaries.sources.list.at}
                      cadence="daily"
                      failed={salaries.sources.list.failed}
                      source={espn}
                    />
                  )
                }
              />
              <ContractDetails contract={player.contract} salaries={salaries} locale={locale} t={t} />
            </Card>
          )}
        </div>
      </div>

      {!former && player.recentGames.length > 0 && (
        <Card>
          <CardHeader title={t("player.recentGames")} icon={<History className="size-4" />} />
          <RecentGames games={player.recentGames} locale={locale} t={t} />
        </Card>
      )}

      {!former && player.splits.length > 0 && (
        <Card>
          <CardHeader title={t("player.splits")} icon={<SplitSquareHorizontal className="size-4" />} />
          <SplitTables splits={player.splits} nextOpponent={nextOpponent} opponents={opponents} locale={locale} t={t} />
        </Card>
      )}

      <Suspense fallback={<Skeleton className="h-64" />}>
        <PathCard path={path} teams={teams} locale={locale} t={t} />
      </Suspense>

      {!former && player.seasons.length > 0 && (
        <Suspense fallback={<Skeleton className="h-[30rem]" />}>
          <CareerCard player={player} teams={teams} today={today} locale={locale} t={t} />
        </Suspense>
      )}

      {player.seasons.length > 0 && (
        <Card>
          <CardHeader title={t("player.seasonBySeason")} icon={<CalendarRange className="size-4" />} />
          <SeasonTable seasons={player.seasons} locale={locale} t={t} />
        </Card>
      )}

      {player.active && (
        <Suspense fallback={null}>
          <TakesAbout player={player.id} />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <NotesAndReports player={player.id} active={player.active} />
      </Suspense>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {honors.length > 0 && (
          <Card>
            <CardHeader
              title={t("player.awards")}
              icon={<Trophy className="size-4" />}
              action={
                wikiHonors.fetchedAt && (
                  <FreshnessStamp
                    at={oldest(read.fetchedAt, wikiHonors.fetchedAt)!}
                    cadence="weekly"
                    verb="checked"
                    failed={wikiHonors.failed}
                    source={`${espn} · ${t("sources.wikipedia")}`}
                  />
                )
              }
            />
            <HonorsList honors={honors} t={t} />
          </Card>
        )}
        {player.news.length > 0 && (
          <Card>
            <CardHeader title={t("player.news")} icon={<Newspaper className="size-4" />} />
            <NewsList news={player.news} locale={locale} />
          </Card>
        )}
      </div>

      <a
        href={`https://www.espn.com/nba/player/_/id/${player.id}`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-2 justify-self-start text-sm text-white/50 hover:text-white"
      >
        <ExternalLink className="size-4" /> {t("player.openOnEspn")}
      </a>
    </div>
  );
}

/**
 * ESPN's double-doubles, triple-doubles, technicals, flagrants and ejections are only complete from the
 * 2000-01 season (Michael Jordan shows 1 triple-double, not 28), so earlier careers leave them out.
 */
const MODERN_ONLY = new Set<string>(["doubleDoubles", "tripleDoubles", "technicalFouls", "flagrantFouls", "ejections"]);

function trustedTotals(totals: StatLine, firstSeason?: number): StatLine {
  if (firstSeason && firstSeason >= 2001) return totals;
  return Object.fromEntries(Object.entries(totals).filter(([key]) => !MODERN_ONLY.has(key)));
}

/** The page's frame while the player loads; the hero as tall as it comes (it wraps more on phones). */
function PlayerSkeleton() {
  return (
    <div className="grid gap-6">
      <Skeleton className="h-[654px] rounded-[2rem] lg:h-[354px]" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}

/**
 * Her private notes on him beside the public off-court reports (for a current player), clearly apart: "My notes"
 * are hers alone, "Public reports" are what outlets published.
 */
async function NotesAndReports({ player, active }: { player: string; active: boolean }) {
  const tz = await getTimeZone(); // request time, so the clock can be read
  const today = dayIn(new Date().toISOString(), tz);
  return (
    <div className="grid grid-cols-1 gap-6">
      <PlayerNotesCard playerId={player} today={today} />
      {active && <PlayerReports player={player} timeZone={tz} />}
    </div>
  );
}

/** The stats card for the chosen part of the season and window, from the box scores. */
async function PlayerWindow({
  player,
  part,
  window,
  query,
  t,
}: {
  player: PlayerDetail;
  part: SeasonPart;
  window: StatWindow;
  query: Record<string, string | undefined>;
  t: Translate;
}) {
  const tz = await getTimeZone(); // request time, so the clock can be read
  const found = await playerWindowStats(player.id, part, window, dayIn(new Date().toISOString(), tz)).catch(
    (error: unknown) => {
      console.error(error);
      return undefined;
    },
  );
  return (
    <PlayerWindowCard
      part={part}
      window={window}
      params={query}
      stats={found?.stats}
      source={found?.source}
      espnSeason={player.season}
      espnSeasonLabel={player.seasonLabel}
      career={player.career}
      t={t}
    />
  );
}

/** His career path from his moves in ESPN's notes, his season rows and his draft; `today` is `YYYY-MM-DD`. */
async function pathOf(player: PlayerDetail, teams: Team[], today: string): Promise<Stint[]> {
  const first = player.seasons[0]?.seasonYear;
  const draft = player.draft?.kind === "pick" ? player.draft : undefined;
  // From the year he was drafted or his first season began.
  const since = Math.min(...[draft?.year, first && first - 1, player.debutYear].filter((y): y is number => Boolean(y)));
  const { moves } = await playerMoves(
    { id: player.id, name: player.name },
    Number.isFinite(since) ? since : 2001,
    today,
  );
  return careerPath({
    seasons: player.seasons,
    moves,
    draft: draft && { year: draft.year, round: draft.round, pick: draft.pick, teamId: draftTeamId(draft.team, teams) },
    currentTeamId: player.teamId,
    active: player.active,
  });
}

/** The bio, with when and how he joined his team once his career path is read. */
async function BioWithJoined({
  path,
  teams,
  locale,
  t,
  render,
}: {
  path: Promise<Stint[] | undefined>;
  teams: Team[];
  locale: Locale;
  t: Translate;
  render: (joined?: string) => ReactNode;
}) {
  const stint = currentStint((await path) ?? []);
  return render(stint && joinedText(stint, teamNamer(teams, locale), locale, t));
}

/** Every team he was with, and how he got there and left. */
async function PathCard({
  path,
  teams,
  locale,
  t,
}: {
  path: Promise<Stint[] | undefined>;
  teams: Team[];
  locale: Locale;
  t: Translate;
}) {
  const stints = await path;
  if (!stints?.length) return null;
  return (
    <Card>
      <CardHeader title={t("player.path.title")} icon={<Route className="size-4" />} />
      <CareerPath path={stints} teams={teams} locale={locale} t={t} />
    </Card>
  );
}

/** An active player's career: regular season and playoffs, team by team, and his career highs. */
async function CareerCard({
  player,
  teams,
  today,
  locale,
  t,
}: {
  player: PlayerDetail;
  teams: Team[];
  today: Promise<string>;
  locale: Locale;
  t: Translate;
}) {
  const seasons = [...new Set(player.seasons.map((s) => s.seasonYear))];
  const current = seasonOf(await today);
  const [career, highs] = await Promise.all([
    getPlayerCareerFetched(player.id),
    getCareerHighsFetched(player.id, seasons, current).catch((error: unknown) => {
      console.error(error);
      return undefined;
    }),
  ]);
  if (!career.data) return null;
  const hasHighs = highs && (highs.data.regular.length > 0 || highs.data.playoffs.length > 0);
  return (
    <Card>
      <CardHeader
        title={t("player.careerCard.title")}
        icon={<Sigma className="size-4" />}
        stamp={
          <FreshnessStamp at={oldest(career.fetchedAt, highs?.fetchedAt)!} cadence="hours" source={t("sources.espn")} />
        }
      />
      <div className="grid gap-6">
        <CareerStatsTables career={career.data} teams={teams} locale={locale} t={t} />
        {hasHighs && (
          <section>
            <h3 className="mb-1 text-sm font-semibold text-white/70">{t("player.careerCard.highs")}</h3>
            <CareerHighTiles highs={highs.data} locale={locale} t={t} />
          </section>
        )}
      </div>
    </Card>
  );
}
