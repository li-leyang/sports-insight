import { ArrowLeft, DatabaseZap, PlugZap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PostgameWorkbench } from "@/features/postgame/components/postgame-workbench";
import type { TeamInfo } from "@/features/postgame/components/team-panel";
import { loadPostgame } from "@/features/postgame/page-data";
import { postgameModels } from "@/features/postgame/provider";
import { teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import { getGame, getGameFetched } from "@/lib/espn/client";
import type { Game } from "@/lib/nba/types";

export async function generateMetadata({ params }: PageProps<"/[locale]/games/[id]/postgame">): Promise<Metadata> {
  const { id } = await params;
  const [game, locale, t] = await Promise.all([getGame(id).catch(() => null), getLocale(), getT()]);
  if (!game) return {};
  return {
    title: `${teamName(game.away.team, locale, true)} ${t("common.at")} ${teamName(game.home.team, locale, true)} · ${t("postgame.title")}`,
  };
}

/**
 * The post-game interview page for one game: the sideline notes, the shortlist for PR, the question sets the game's
 * checkpoints bring, PR's pick or the fallback, and the answer's translation. Built for a phone in one hand.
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
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  const side = (s: Game["home"]): TeamInfo => ({
    id: s.team.id,
    name: teamName(s.team, locale, true),
    abbreviation: s.team.abbreviation,
    logo: s.team.logo,
  });
  const teams: [TeamInfo, TeamInfo] = [side(game.away), side(game.home)];
  const data = await loadPostgame(game.id, [game.away.team.id, game.home.team.id]);
  return (
    <div className="mx-auto grid max-w-5xl gap-4">
      <header className="grid grid-cols-1 gap-1">
        <Link
          href={localePath(locale, `/games/${game.id}`)}
          className="flex h-9 w-fit items-center gap-1.5 text-sm font-medium text-white/55 transition hover:text-white"
        >
          <ArrowLeft className="size-4" />
          {t("postgame.backToGame")}
        </Link>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("postgame.title")}</h1>
        <p className="text-sm text-white/55">
          {teams[0].name} {t("common.at")} {teams[1].name}
        </p>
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
          initial={data}
          configured={postgameModels("questions", process.env).length > 0}
        />
      )}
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
