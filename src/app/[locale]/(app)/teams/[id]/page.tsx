import { CalendarClock, ClipboardList, History, Trophy, Users, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { TakesAbout } from "@/features/brief/components/takes-about";
import { TransactionsCard } from "@/features/transactions/components/transactions-card";
import { Skeleton } from "@/components/ui/skeleton";
import { GameRow } from "@/features/games/components/game-row";
import { recentForm } from "@/features/games/form";
import { splitGames } from "@/features/games/time";
import { coachingStaff, coachingStaffs } from "@/features/teams/coaches";
import { CoachingStaffView } from "@/features/teams/components/coaching-staff";
import { teamOwners, teamOwnership } from "@/features/teams/owners";
import { RosterList } from "@/features/teams/components/roster-list";
import { dayIn } from "@/features/calendar/model";
import { getTimeZone } from "@/lib/time-zone";
import { PlayoffHistoryView } from "@/features/teams/components/playoff-history";
import { seasonCapLevels, seasonSalaries, teamPayrolls } from "@/features/salaries/api";
import { PayrollHistory } from "@/features/salaries/components/payroll-history";
import { currentSeasonEnd } from "@/features/salaries/model";
import { TeamHero } from "@/features/teams/components/team-hero";
import { playoffHistory, playoffSeasons } from "@/features/teams/history";
import { teamExtra, teamName } from "@/i18n/names";
import { getLocale, getT } from "@/i18n/server";
import type { Translate } from "@/i18n/translator";
import {
  getBoxScore,
  getHeadCoachFetched,
  getRosterFetched,
  getTeam,
  getTeamFetched,
  getTeamRanksFetched,
  getTeamSchedule,
  getTeamScheduleFetched,
} from "@/lib/espn/client";
import { oldest } from "@/lib/freshness";
import { leagueStats } from "@/features/stats/api";
import type { Game, PlayerSummary } from "@/lib/nba/types";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";

export async function generateMetadata({ params }: PageProps<"/[locale]/teams/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (!teamExtra(id)) return {};
  const [team, locale] = await Promise.all([getTeam(id), getLocale()]);
  return { title: teamName(team, locale) };
}

export default function TeamPage({ params }: PageProps<"/[locale]/teams/[id]">) {
  return (
    <Suspense fallback={<TeamSkeleton />}>
      <TeamContent params={params} />
    </Suspense>
  );
}

async function TeamContent({ params }: { params: PageProps<"/[locale]/teams/[id]">["params"] }) {
  const { id } = await params;
  if (!teamExtra(id)) notFound();
  const tz = await getTimeZone(); // request time, so the clock can be read
  const today = dayIn(new Date().toISOString(), tz);
  const [teamRead, rosterRead, coachRead, ranksRead, schedule, staffs, owners, history, locale, t] = await Promise.all([
    getTeamFetched(id),
    getRosterFetched(id),
    getHeadCoachFetched(id),
    getTeamRanksFetched(),
    getTeamSchedule(id),
    coachingStaffs(),
    teamOwners(),
    playoffSeasons(),
    getLocale(),
    getT(),
  ]);
  const [team, roster, ranks] = [teamRead.data, rosterRead.data, ranksRead.data];
  // ESPN's franchise venue can be years out of date (e.g. a renamed or replaced arena); its home games are not.
  const homeVenue = schedule.find((g) => g.home.team.id === id && !g.neutralSite && g.venue)?.venue;
  const staff = coachingStaff(id, coachRead.data, staffs.data);
  const ownership = teamOwnership(id, owners.data);
  const espn = t("sources.espn");
  const wikipedia = t("sources.wikipedia");
  // Assistants (and the head coach's Chinese name) from Wikipedia, the head coach from ESPN: the older read.
  const staffAt = oldest(coachRead.fetchedAt, staffs.fetchedAt);

  return (
    // One explicit column: an implicit one grows to fit long unbroken content (a truncated name) on phones.
    <div className="grid grid-cols-1 gap-6">
      <TeamHero
        team={{ ...team, venue: homeVenue ?? team.venue }}
        rank={ranks[team.id]}
        ownership={ownership}
        locale={locale}
        t={t}
        updated={
          <div className="flex flex-wrap justify-end gap-x-4 gap-y-1">
            <FreshnessStamp
              at={oldest(teamRead.fetchedAt, ranksRead.fetchedAt)!}
              cadence="hours"
              source={espn}
              className="text-white/55"
            />
            {ownership && owners.fetchedAt && (
              <FreshnessStamp
                at={owners.fetchedAt}
                cadence="weekly"
                verb="checked"
                failed={owners.failed}
                source={`${t("owners.label")} · ${wikipedia}`}
                className="text-white/55"
              />
            )}
          </div>
        }
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Suspense
          fallback={
            <>
              <Skeleton className="h-80" />
              <Skeleton className="h-80" />
            </>
          }
        >
          <Schedule teamId={id} />
        </Suspense>
      </div>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <TransactionsCard team={team.id} />
      </Suspense>
      <Suspense fallback={null}>
        <TakesAbout team={team.id} />
      </Suspense>
      <Card>
        <CardHeader
          title={t("history.title")}
          icon={<Trophy className="size-4" />}
          action={
            history.fetchedAt && (
              <FreshnessStamp
                at={history.fetchedAt}
                cadence="weekly"
                verb="checked"
                failed={history.failed}
                source={wikipedia}
              />
            )
          }
        />
        <PlayoffHistoryView history={playoffHistory(team.id, history.data)} t={t} />
      </Card>
      <Card>
        <CardHeader
          title={t("coaches.title")}
          icon={<ClipboardList className="size-4" />}
          action={
            staffAt && (
              <FreshnessStamp
                at={staffAt}
                cadence="weekly"
                verb="checked"
                failed={staffs.failed}
                source={`${espn} · ${wikipedia}`}
              />
            )
          }
        />
        <CoachingStaffView staff={staff} locale={locale} t={t} />
      </Card>
      {/* Ten seasons of salary rankings: streamed, so the rest of the page doesn't wait for them. */}
      <Suspense fallback={<PayrollHistorySkeleton t={t} />}>
        <PayrollHistoryCard teamId={id} today={today} />
      </Suspense>
      <Card role="region" aria-label={t("team.roster")}>
        <CardHeader
          title={`${t("team.roster")} · ${roster.length}`}
          icon={<Users className="size-4" />}
          action={<FreshnessStamp at={rosterRead.fetchedAt} cadence="hours" source={espn} />}
        />
        <Suspense fallback={<Skeleton className="mb-5 h-[76px] sm:h-14" />}>
          <PayrollBanner teamId={id} today={today} />
        </Suspense>
        {/* The numbers come from a season of box scores, so the table streams in after the rest. */}
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Roster players={roster} schedule={schedule} today={today} />
        </Suspense>
      </Card>
    </div>
  );
}

/** The team's payroll and league rank in each season the Salaries page offers; nothing if it has none. */
async function PayrollHistoryCard({ teamId, today }: { teamId: string; today: string }) {
  const [{ seasons: payrolls, sources }, locale, t] = await Promise.all([
    teamPayrolls(teamId, today),
    getLocale(),
    getT(),
  ]);
  if (!payrolls.length) return null;
  return (
    <Card>
      <CardHeader
        title={t("salaries.payrollHistory")}
        icon={<Wallet className="size-4" />}
        action={
          sources.list && (
            <FreshnessStamp
              at={sources.list.at}
              cadence="daily"
              failed={sources.list.failed}
              source={t("sources.espn")}
            />
          )
        }
      />
      <PayrollHistory
        team={teamId}
        seasons={payrolls}
        now={currentSeasonEnd(today)}
        levels={seasonCapLevels}
        locale={locale}
        t={t}
      />
    </Card>
  );
}

/** The payroll card's frame while its seasons load, as tall as ten seasons (phones wrap each row in two). */
function PayrollHistorySkeleton({ t }: { t: Translate }) {
  return (
    <Card>
      <CardHeader title={t("salaries.payrollHistory")} icon={<Wallet className="size-4" />} />
      <Skeleton className="h-[572px] sm:h-[408px]" />
    </Card>
  );
}

/** This season's payroll as the salary rankings have it (ESPN's salary list and rosters together). */
async function PayrollBanner({ teamId, today }: { teamId: string; today: string }) {
  const [season, locale, t] = await Promise.all([seasonSalaries(currentSeasonEnd(today), today), getLocale(), getT()]);
  const payroll = season.teams.find((p) => p.team === teamId);
  if (!payroll) return null;
  return (
    <div className="mb-5 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-2xl bg-white/[0.04] px-4 py-3">
      <span className="flex items-center gap-1.5 text-sm font-medium text-white/60">
        <Wallet className="size-4" /> {t("team.payroll")}
      </span>
      <span className="text-gradient text-2xl font-bold tabular">{formatMoney(payroll.payroll, locale)}</span>
      <span className="text-xs text-white/45">{t("team.payrollBody", { rank: payroll.rank, n: payroll.players })}</span>
    </div>
  );
}

/** The roster with this regular season's numbers and salaries, and who started the team's latest game. */
async function Roster({ players, schedule, today }: { players: PlayerSummary[]; schedule: Game[]; today: string }) {
  const latest = schedule.filter((g) => g.state === "post").sort((a, b) => b.date.localeCompare(a.date))[0];
  const [season, league, box, locale, t] = await Promise.all([
    seasonSalaries(currentSeasonEnd(today), today),
    leagueStats("regular", "season", today).catch(() => undefined),
    latest ? getBoxScore(latest.id).catch(() => undefined) : undefined,
    getLocale(),
    getT(),
  ]);
  const salaries = new Map([
    ...season.twoWay.map((id) => [id, 0] as const),
    ...season.players.map((p) => [p.id, p.salary] as const),
  ]);
  const onRoster = new Set(players.map((p) => p.id));
  const starters = new Set(
    (box?.teams ?? []).flatMap((team) => team.players).flatMap((p) => (p.starter && onRoster.has(p.id) ? [p.id] : [])),
  );
  const stats = new Map((league?.players ?? []).filter((p) => onRoster.has(p.id)).map((p) => [p.id, p.stats]));
  return <RosterList players={players} salaries={salaries} stats={stats} starters={starters} locale={locale} t={t} />;
}

async function Schedule({ teamId }: { teamId: string }) {
  const [read, locale, t] = await Promise.all([getTeamScheduleFetched(teamId), getLocale(), getT()]);
  const games = read.data;
  await connection(); // "upcoming" depends on the current time
  const stamp = <FreshnessStamp at={read.fetchedAt} cadence="hours" source={t("sources.espn")} />;
  const { upcoming, past } = splitGames(games, new Date());
  const form = recentForm(past, teamId);
  return (
    <>
      <Card>
        <CardHeader title={t("team.upcomingGames")} icon={<CalendarClock className="size-4" />} action={stamp} />
        <ul>
          {/* As many as the results next to it, so the two cards line up. */}
          {upcoming.slice(0, 10).map((g) => (
            <GameRow key={g.id} game={g} teamId={teamId} locale={locale} t={t} />
          ))}
        </ul>
      </Card>
      <Card>
        <CardHeader
          title={t("team.recentResults")}
          icon={<History className="size-4" />}
          action={
            form.games.length > 0 && (
              <span className="flex items-center gap-1.5 text-xs font-semibold">
                <span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-white/75 tabular">
                  {t("team.lastGames", { n: form.games.length, wins: form.wins, losses: form.losses })}
                </span>
                {/* A streak of one isn't a streak. */}
                {form.streak && form.streak.n > 1 && (
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-1 tabular",
                      form.streak.won ? "bg-mint-400/15 text-mint-400" : "bg-rose-400/15 text-rose-400",
                    )}
                  >
                    {t(form.streak.won ? "team.winStreak" : "team.lossStreak", { n: form.streak.n })}
                  </span>
                )}
              </span>
            )
          }
        />
        <ul>
          {form.games.map((g) => (
            <GameRow key={g.id} game={g} teamId={teamId} locale={locale} t={t} />
          ))}
        </ul>
      </Card>
    </>
  );
}

/** The page's frame while the team loads; the hero as tall as it comes (it wraps more on phones). */
function TeamSkeleton() {
  return (
    <div className="grid gap-6">
      <Skeleton className="h-[600px] rounded-[2rem] lg:h-[392px]" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-80" />
        <Skeleton className="h-80" />
      </div>
    </div>
  );
}
