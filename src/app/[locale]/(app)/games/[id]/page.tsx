import { ArrowRight, Mic, MicVocal, PlugZap } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { GameHero, readerTipOff } from "@/features/games/components/game-hero";
import { GameNotes } from "@/features/player-notes/components/game-notes";
import { PrepWorkbench } from "@/features/prep/components/prep-workbench";
import { chooseModel } from "@/features/prep/provider";
import { loadGamePreps } from "@/features/prep/store";
import { teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import { getGame, getGameFetched } from "@/lib/espn/client";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import type { Game } from "@/lib/nba/types";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata({ params }: PageProps<"/[locale]/games/[id]">): Promise<Metadata> {
  const { id } = await params;
  const [game, locale, t] = await Promise.all([getGame(id).catch(() => null), getLocale(), getT()]);
  if (!game) return {};
  return {
    title: `${teamName(game.away.team, locale, true)} ${t("common.at")} ${teamName(game.home.team, locale, true)} · ${t("prep.title")}`,
  };
}

/** One game: who, when and where, and the pregame broadcast prep a model writes for it. */
export default function GamePage({ params, searchParams }: PageProps<"/[locale]/games/[id]">) {
  return (
    <Suspense fallback={<GameSkeleton />}>
      <GameContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function GameContent({
  params,
  searchParams,
}: Pick<PageProps<"/[locale]/games/[id]">, "params" | "searchParams">) {
  const { id } = await params;
  const read = await getGameFetched(id);
  const game = read.data;
  if (!game) notFound();
  const [timeZone, locale, t] = await Promise.all([getTimeZone(), getLocale(), getT()]);
  return (
    <div className="grid grid-cols-1 gap-6">
      <GameHero
        game={game}
        timeZone={timeZone}
        locale={locale}
        t={t}
        updated={
          <FreshnessStamp
            at={read.fetchedAt}
            // A finished game no longer changes; one to come or on is read again hourly.
            cadence={game.state === "post" ? "final" : "hours"}
            source={t("sources.espn")}
          />
        }
      />
      <Suspense fallback={<PrepSkeleton />}>
        <Prep game={game} timeZone={timeZone} searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={null}>
        <GameNotes teams={[game.away.team, game.home.team]} />
      </Suspense>
    </div>
  );
}

async function Prep({
  game,
  timeZone,
  searchParams,
}: {
  game: Game;
  timeZone: string;
  searchParams: PageProps<"/[locale]/games/[id]">["searchParams"];
}) {
  const { prep } = await searchParams;
  const [data, locale, t] = await Promise.all([
    loadGamePreps(game.id, typeof prep === "string" ? prep : undefined),
    getLocale(),
    getT(),
  ]);
  if (data === undefined) {
    return (
      <Card>
        <EmptyState icon={<PlugZap />} title={t("auth.notConfigured")} body={t("auth.notConfiguredBody")} />
      </Card>
    );
  }
  const matchup = `${teamName(game.away.team, locale)} ${t("common.at")} ${teamName(game.home.team, locale)}`;
  // The same prep on the Prep tab: there while the game is ahead, in its archive once it is over.
  const inTab =
    game.state === "post"
      ? data.open && `/prep/archive/${data.open.id}`
      : data.open
        ? `/prep?prep=${data.open.id}`
        : `/prep?game=${game.id}`;
  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-2">
        <Link
          href={localePath(locale, `/games/${game.id}/postgame`)}
          className="hover:text-court-200 flex h-9 items-center gap-1.5 text-sm font-medium text-court-300 transition"
        >
          <MicVocal className="size-4" />
          {t("postgame.open")}
          <ArrowRight className="size-4" />
        </Link>
        {inTab && (
          <Link
            href={localePath(locale, inTab)}
            className="hover:text-court-200 flex h-9 items-center gap-1.5 text-sm font-medium text-court-300 transition"
          >
            <Mic className="size-4" />
            {t("prepTab.openInTab")}
            <ArrowRight className="size-4" />
          </Link>
        )}
      </div>
      <PrepWorkbench
        key={data.open?.id ?? "new"}
        gameId={game.id}
        provider={chooseModel(process.env)?.provider}
        matchup={matchup}
        tipOff={readerTipOff(game.date, timeZone, locale)}
        list={data.list}
        open={data.open}
        quota={data.quota}
        webChecks={data.webChecks}
        timeZone={timeZone}
      />
    </div>
  );
}

function PrepSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <Skeleton className="h-[40rem]" />
      <Skeleton className="h-96" />
    </div>
  );
}

function GameSkeleton() {
  return (
    <div className="grid gap-6">
      {/* As tall as the game's hero. */}
      <Skeleton className="h-[358px] rounded-[2rem]" />
      <PrepSkeleton />
    </div>
  );
}
