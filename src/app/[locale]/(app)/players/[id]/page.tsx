import {
  BarChart3,
  CalendarRange,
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
import { Suspense } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { BioList } from "@/features/players/components/bio-list";
import { ContractDetails } from "@/features/players/components/contract-card";
import { NewsList } from "@/features/players/components/news-list";
import { PlayerHero } from "@/features/players/components/player-hero";
import { RecentGames } from "@/features/players/components/recent-games";
import { SeasonTable } from "@/features/players/components/season-table";
import { SplitTables } from "@/features/players/components/split-tables";
import { StatTiles } from "@/features/players/components/stat-tiles";
import { playerName } from "@/i18n/player-names";
import { getLocale, getT } from "@/i18n/server";
import { getPlayer, getTeamSchedule, getTeams } from "@/lib/espn/client";

export async function generateMetadata({ params }: PageProps<"/[locale]/players/[id]">): Promise<Metadata> {
  const { id } = await params;
  const [player, locale] = await Promise.all([getPlayer(id), getLocale()]);
  return player ? { title: playerName(player, locale) } : {};
}

export default function PlayerPage({ params }: PageProps<"/[locale]/players/[id]">) {
  return (
    <Suspense fallback={<PlayerSkeleton />}>
      <PlayerContent params={params} />
    </Suspense>
  );
}

async function PlayerContent({ params }: { params: PageProps<"/[locale]/players/[id]">["params"] }) {
  const { id } = await params;
  const [player, locale, t] = await Promise.all([getPlayer(id), getLocale(), getT()]);
  if (!player) notFound();
  const [teams, schedule] = await Promise.all([
    getTeams(),
    player.teamId ? getTeamSchedule(player.teamId) : Promise.resolve([]),
  ]);
  const nextGame = schedule.find((g) => g.state !== "post");
  const nextOpponent = nextGame && (nextGame.home.team.id === player.teamId ? nextGame.away : nextGame.home).team.id;
  const opponents = new Map(teams.map((team) => [team.id, team]));

  return (
    <div className="grid gap-6">
      <PlayerHero player={player} locale={locale} t={t} />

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

      <div className="grid items-start gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title={player.seasonLabel ?? t("player.thisSeason")} icon={<BarChart3 className="size-4" />} />
          <StatTiles season={player.season} career={player.career} t={t} />
        </Card>
        <div className="grid gap-6">
          <Card>
            <CardHeader title={t("player.bio")} icon={<UserRound className="size-4" />} />
            <BioList player={player} locale={locale} t={t} />
          </Card>
          <Card>
            <CardHeader title={t("player.contract")} icon={<Wallet className="size-4" />} />
            <ContractDetails contract={player.contract} locale={locale} t={t} />
          </Card>
        </div>
      </div>

      {player.recentGames.length > 0 && (
        <Card>
          <CardHeader title={t("player.recentGames")} icon={<History className="size-4" />} />
          <RecentGames games={player.recentGames} locale={locale} t={t} />
        </Card>
      )}

      {player.splits.length > 0 && (
        <Card>
          <CardHeader title={t("player.splits")} icon={<SplitSquareHorizontal className="size-4" />} />
          <SplitTables splits={player.splits} nextOpponent={nextOpponent} opponents={opponents} locale={locale} t={t} />
        </Card>
      )}

      {player.seasons.length > 0 && (
        <Card>
          <CardHeader title={t("player.seasonBySeason")} icon={<CalendarRange className="size-4" />} />
          <SeasonTable seasons={player.seasons} locale={locale} t={t} />
        </Card>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        {player.news.length > 0 && (
          <Card>
            <CardHeader title={t("player.news")} icon={<Newspaper className="size-4" />} />
            <NewsList news={player.news} locale={locale} />
          </Card>
        )}
        {player.awards.length > 0 && (
          <Card>
            <CardHeader title={t("player.awards")} icon={<Trophy className="size-4" />} />
            <ul className="flex flex-wrap gap-2">
              {player.awards.map((a) => (
                <li key={a.name} className="rounded-full bg-white/[0.06] px-3 py-1.5 text-sm">
                  <span className="font-bold text-gold-400">{a.count}</span> {a.name}
                </li>
              ))}
            </ul>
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

function PlayerSkeleton() {
  return (
    <div className="grid gap-6">
      <Skeleton className="h-80 rounded-[2rem]" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}
