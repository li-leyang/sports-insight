import { ArrowLeft, DatabaseZap, PlugZap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { readerTipOff } from "@/features/games/components/game-hero";
import type { TeamInfo } from "@/features/postgame/components/player-bits";
import { GameNotes } from "@/features/player-notes/components/game-notes";
import { PostgameWorkbench } from "@/features/postgame/components/postgame-workbench";
import { StatusPill } from "@/features/postgame/components/status-pill";
import { loadPostgame } from "@/features/postgame/page-data";
import { postgameModels } from "@/features/postgame/provider";
import { teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import { getGame, getGameFetched } from "@/lib/espn/client";
import type { Game } from "@/lib/nba/types";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata({ params }: PageProps<"/[locale]/games/[id]/postgame">): Promise<Metadata> {
  const { id } = await params;
  const [game, locale, t] = await Promise.all([getGame(id).catch(() => null), getLocale(), getT()]);
  if (!game) return {};
  return {
    title: `${teamName(game.away.team, locale, true)} ${t("common.at")} ${teamName(game.home.team, locale, true)} · ${t("postgame.title")}`,
  };
}

/**
 * The post-game interview workspace for one game (from the Post-game tab, or the game's page): open from tip-off
 * until the interview is done. Built for a phone in one hand.
 */
export default function PostgamePage({ params }: PageProps<"/[locale]/games/[id]/postgame">) {
  return (
    <Suspense fallback={<PostgameSkeleton />}>
      <PostgameContent params={params} />
    </Suspense>
  );
}

async function PostgameContent({ params }: Pick<PageProps<"/[locale]/games/[id]/postgame">, "params">) {
  const { id } = await params;
  const read = await getGameFetched(id);
  const game = read.data;
  if (!game) notFound();
  const [locale, t, timeZone] = await Promise.all([getLocale(), getT(), getTimeZone()]);
  const side = (s: Game["home"]): TeamInfo => ({
    id: s.team.id,
    name: teamName(s.team, locale, true),
    abbreviation: s.team.abbreviation,
    logo: s.team.logo,
  });
  const teams: [TeamInfo, TeamInfo] = [side(game.away), side(game.home)];
  const data = await loadPostgame(game.id, [game.away.team.id, game.home.team.id], game);
  const status = typeof data === "object" ? data.status : undefined;
  return (
    <div className="mx-auto grid max-w-5xl gap-4">
      <header className="grid grid-cols-1 gap-1">
        <div className="flex items-center justify-between gap-3">
          <Link
            href={localePath(locale, "/postgame")}
            className="-ml-2 flex h-11 w-fit items-center gap-1.5 rounded-full px-2 text-sm font-medium text-white/60 transition hover:text-white"
          >
            <ArrowLeft className="size-4" />
            {t("postgame.backToTab")}
          </Link>
          <Link
            href={localePath(locale, `/games/${game.id}`)}
            className="flex h-11 items-center rounded-full px-2 text-sm font-medium text-white/50 transition hover:text-white"
          >
            {t("postgame.toGame")}
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {teams[0].name} <span className="text-white/40">@</span> {teams[1].name}
          </h1>
          {status && <StatusPill status={status} t={t} />}
        </div>
      </header>
      {data === undefined ? (
        <Card>
          <EmptyState icon={<PlugZap />} title={t("auth.notConfigured")} body={t("auth.notConfiguredBody")} />
        </Card>
      ) : data === "not_ready" ? (
        <Card>
          <EmptyState icon={<DatabaseZap />} title={t("postgame.notReadyTitle")} body={t("postgame.notReadyBody")} />
        </Card>
      ) : (
        <PostgameWorkbench
          gameId={game.id}
          teams={teams}
          tipOff={readerTipOff(game.date, timeZone, locale)}
          scheduled={{ state: game.state, date: game.date }}
          initial={data}
          configured={postgameModels("questions", process.env).length > 0}
        />
      )}
      <Suspense fallback={null}>
        <GameNotes teams={[game.away.team, game.home.team]} />
      </Suspense>
    </div>
  );
}

function PostgameSkeleton() {
  return (
    <div className="mx-auto grid max-w-5xl gap-4">
      <Skeleton className="h-20" />
      <Skeleton className="h-14" />
      <Skeleton className="h-28" />
      <Skeleton className="h-40" />
      <Skeleton className="h-96" />
    </div>
  );
}
