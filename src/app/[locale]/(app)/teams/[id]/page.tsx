import { CalendarClock, ClipboardList, History, Trophy, Users, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { TransactionsCard } from "@/features/transactions/components/transactions-card";
import { Skeleton } from "@/components/ui/skeleton";
import { GameRow } from "@/features/games/components/game-row";
import { recentForm } from "@/features/games/form";
import { splitGames } from "@/features/games/time";
import { coachingStaff } from "@/features/teams/coaches";
import { CoachingStaffView } from "@/features/teams/components/coaching-staff";
import { RosterList } from "@/features/teams/components/roster-list";
import { dayIn } from "@/features/calendar/model";
import { getTimeZone } from "@/lib/time-zone";
import { PlayoffHistoryView } from "@/features/teams/components/playoff-history";
import { seasonSalaries, teamPayrolls } from "@/features/salaries/api";
import { PayrollHistory } from "@/features/salaries/components/payroll-history";
import { currentSeasonEnd } from "@/features/salaries/model";
import { TeamHero } from "@/features/teams/components/team-hero";
import { playoffHistory } from "@/features/teams/history";
import { teamExtra, teamName } from "@/i18n/names";
import { getLocale, getT } from "@/i18n/server";
import { getHeadCoach, getRoster, getTeam, getTeamSchedule, getTeamRanks } from "@/lib/espn/client";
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
  const [team, roster, headCoach, ranks, schedule, payrolls, season, locale, t] = await Promise.all([
    getTeam(id),
    getRoster(id),
    getHeadCoach(id),
    getTeamRanks(),
    getTeamSchedule(id),
    teamPayrolls(id, today),
    seasonSalaries(currentSeasonEnd(today), today),
    getLocale(),
    getT(),
  ]);
  // ESPN's franchise venue can be years out of date (e.g. a renamed or replaced arena); its home games are not.
  const homeVenue = schedule.find((g) => g.home.team.id === id && !g.neutralSite && g.venue)?.venue;
  // This season's payroll as the salary rankings have it (ESPN's salary list and rosters together).
  const payroll = payrolls[0]?.end === currentSeasonEnd(today) ? payrolls[0].payroll : undefined;
  const staff = coachingStaff(id, headCoach);

  return (
    // One explicit column: an implicit one grows to fit long unbroken content (a truncated name) on phones.
    <div className="grid grid-cols-1 gap-6">
      <TeamHero team={{ ...team, venue: homeVenue ?? team.venue }} rank={ranks[team.id]} locale={locale} t={t} />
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
      <Card>
        <CardHeader title={t("history.title")} icon={<Trophy className="size-4" />} />
        <PlayoffHistoryView history={playoffHistory(team.id)} t={t} />
      </Card>
      <Card>
        <CardHeader title={t("coaches.title")} icon={<ClipboardList className="size-4" />} />
        <CoachingStaffView staff={staff} locale={locale} t={t} />
      </Card>
      {payrolls.length > 0 && (
        <Card>
          <CardHeader title={t("salaries.payrollHistory")} icon={<Wallet className="size-4" />} />
          <PayrollHistory team={id} seasons={payrolls} locale={locale} t={t} />
        </Card>
      )}
      <Card role="region" aria-label={t("team.roster")}>
        <CardHeader title={`${t("team.roster")} · ${roster.length}`} icon={<Users className="size-4" />} />
        {payroll && (
          <div className="mb-5 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-2xl bg-white/[0.04] px-4 py-3">
            <span className="flex items-center gap-1.5 text-sm font-medium text-white/60">
              <Wallet className="size-4" /> {t("team.payroll")}
            </span>
            <span className="text-gradient text-2xl font-bold tabular">{formatMoney(payroll.payroll, locale)}</span>
            <span className="text-xs text-white/45">
              {t("team.payrollBody", { rank: payroll.rank, n: payroll.players })}
            </span>
          </div>
        )}
        <RosterList
          players={roster}
          salaries={new Map(season.players.map((p) => [p.id, p.salary]))}
          locale={locale}
          t={t}
        />
      </Card>
    </div>
  );
}

async function Schedule({ teamId }: { teamId: string }) {
  const [games, locale, t] = await Promise.all([getTeamSchedule(teamId), getLocale(), getT()]);
  await connection(); // "upcoming" depends on the current time
  const { upcoming, past } = splitGames(games, new Date());
  const form = recentForm(past, teamId);
  return (
    <>
      <Card>
        <CardHeader title={t("team.upcomingGames")} icon={<CalendarClock className="size-4" />} />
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

function TeamSkeleton() {
  return (
    <div className="grid gap-6">
      <Skeleton className="h-72 rounded-[2rem]" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-80" />
        <Skeleton className="h-80" />
      </div>
    </div>
  );
}
