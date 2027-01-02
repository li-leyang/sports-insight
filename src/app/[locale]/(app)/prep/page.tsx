import { Archive, CalendarOff, PlugZap } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { dayIn } from "@/features/calendar/model";
import { readerTipOff } from "@/features/games/components/game-hero";
import { gameMilestones } from "@/features/milestones/api";
import { MilestonesCard, MilestonesCardSkeleton } from "@/features/milestones/components/milestones-card";
import { GameNotes } from "@/features/player-notes/components/game-notes";
import { ComingUp, FocusCard } from "@/features/prep/components/prep-tab-parts";
import { PrepTabHeader } from "@/features/prep/components/prep-tab-header";
import { PrepWorkbench } from "@/features/prep/components/prep-workbench";
import { getFocus } from "@/features/prep/library";
import { chooseModel } from "@/features/prep/provider";
import { PREPS_PER_DAY, PREPS_PER_HOUR } from "@/features/prep/quota";
import { loadGamePreps } from "@/features/prep/store";
import { SaveOffline } from "@/features/pwa/components/save-offline";
import { offlineBundle, offlineUserKey } from "@/features/pwa/offline-bundle";
import type { Locale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";
import type { Translate } from "@/i18n/translator";
import type { Game } from "@/lib/nba/types";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("prepTab.title") };
}

type Search = PageProps<"/[locale]/prep">["searchParams"];

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

/**
 * The Prep tab: her next covered game (or the league's, when she covers none) with its prep to write, open,
 * write again and copy, and the next few games with where each prep stands. Preps for games that are over are
 * under Archive. The header and the card come first; the prep streams in behind a stand-in of the same form.
 */
export default async function PrepPage({ searchParams }: PageProps<"/[locale]/prep">) {
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  return (
    <div>
      <PrepTabHeader view="next" locale={locale} t={t} />
      <Suspense fallback={<FocusFallback locale={locale} t={t} />}>
        <FocusSection searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Her preps' quota is unknown until they load: the stand-in shows a full one, hidden. */
const FULL_QUOTA = { hourLeft: PREPS_PER_HOUR, dayLeft: PREPS_PER_DAY };

function WorkbenchStandIn({
  game,
  timeZone,
  locale,
  t,
}: {
  game?: Game;
  timeZone: string;
  locale: Locale;
  t: Translate;
}) {
  return (
    <PrepWorkbench
      loading
      gameId={game?.id ?? ""}
      provider={chooseModel(process.env)?.provider}
      matchup={game ? matchupOf(game, locale, t) : ""}
      tipOff={game ? readerTipOff(game.date, timeZone, locale) : ""}
      list={[]}
      quota={FULL_QUOTA}
      timeZone={timeZone}
    />
  );
}

function FocusFallback({ locale, t }: { locale: Locale; t: Translate }) {
  return (
    <div className="grid grid-cols-1 gap-6">
      <FocusCard locale={locale} t={t} />
      <OfflineSkeleton />
      <ComingUp locale={locale} t={t} />
      <WorkbenchStandIn timeZone="UTC" locale={locale} t={t} />
    </div>
  );
}

const matchupOf = (game: Game, locale: Locale, t: Translate) =>
  `${teamName(game.away.team, locale)} ${t("common.at")} ${teamName(game.home.team, locale)}`;

async function FocusSection({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const prep = one(params.prep);
  const [data, timeZone, locale, t] = await Promise.all([
    getFocus(one(params.game), prep),
    getTimeZone(),
    getLocale(),
    getT(),
  ]);
  // A prep for a game that is over opens in the archive.
  if (data.archived) redirect(localePath(locale, `/prep/archive/${data.archived}`));
  if (data.library === undefined) {
    return (
      <Card>
        <EmptyState icon={<PlugZap />} title={t("auth.notConfigured")} body={t("auth.notConfiguredBody")} />
      </Card>
    );
  }
  const { focus } = data;
  if (!focus) {
    return (
      <Card>
        <EmptyState
          icon={<CalendarOff />}
          title={t("prepTab.noGamesTitle")}
          body={t("prepTab.noGamesBody")}
          action={
            <ButtonLink href={localePath(locale, "/prep/archive")} variant="secondary">
              <Archive className="size-4" />
              {t("prepTab.archive")}
            </ButtonLink>
          }
        />
      </Card>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-6">
      <FocusCard focus={focus} state={focus.state} locale={locale} t={t} />
      <Suspense fallback={<OfflineSkeleton />}>
        <OfflineCard game={focus.game} covered={focus.covered} />
      </Suspense>
      <ComingUp items={data.comingUp} coversAny={data.coversAny} locale={locale} t={t} />
      <Suspense key={`milestones-${focus.game.id}`} fallback={<MilestonesCardSkeleton t={t} />}>
        <FocusMilestones game={focus.game} timeZone={timeZone} />
      </Suspense>
      <Suspense
        key={focus.game.id}
        fallback={<WorkbenchStandIn game={focus.game} timeZone={timeZone} locale={locale} t={t} />}
      >
        <FocusPrep game={focus.game} prep={prep} timeZone={timeZone} />
      </Suspense>
      <Suspense key={`notes-${focus.game.id}`} fallback={null}>
        <GameNotes teams={[focus.game.away.team, focus.game.home.team]} />
      </Suspense>
    </div>
  );
}

/** Milestones and records within reach in the game for both teams' players, read from ESPN as the page loads. */
async function FocusMilestones({ game, timeZone }: { game: Game; timeZone: string }) {
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  const data = await gameMilestones(game, dayIn(new Date().toISOString(), timeZone)).catch((error: unknown) => {
    console.error(`Milestones for ${game.id} failed`, error);
    return undefined;
  });
  return <MilestonesCard game={game} data={data} locale={locale} t={t} timeZone={timeZone} />;
}

/** Her preps for the game: the one asked for open (else the newest), ready to write again. */
async function FocusPrep({ game, prep, timeZone }: { game: Game; prep?: string; timeZone: string }) {
  const [data, locale, t] = await Promise.all([loadGamePreps(game.id, prep), getLocale(), getT()]);
  if (!data) return null;
  return (
    <PrepWorkbench
      key={data.open?.id ?? "new"}
      gameId={game.id}
      provider={chooseModel(process.env)?.provider}
      matchup={matchupOf(game, locale, t)}
      tipOff={readerTipOff(game.date, timeZone, locale)}
      list={data.list}
      open={data.open}
      quota={data.quota}
      webChecks={data.webChecks}
      timeZone={timeZone}
    />
  );
}

/** The offline card's place while her preps load, as tall as the card. */
function OfflineSkeleton() {
  return <Skeleton className="h-[9.5rem] rounded-[var(--radius-card)]" />;
}

/**
 * "Save for offline" for the game: her prep, the post-game pages, both teams and their players, and Today, kept
 * on the phone for an arena with no connection (src/features/pwa/service-worker.js).
 */
async function OfflineCard({ game, covered }: { game: Game; covered: boolean }) {
  const [user, preps, locale] = await Promise.all([getCurrentUser(), loadGamePreps(game.id), getLocale()]);
  if (!user) return null;
  const label = `${teamName(game.away.team, locale, true)} @ ${teamName(game.home.team, locale, true)}`;
  const prepIds = (preps?.list ?? []).slice(0, 5).map((p) => p.id);
  const bundle = await offlineBundle(game, label, locale, prepIds);
  return <SaveOffline bundle={bundle} userKey={offlineUserKey(user.id)} covered={covered} />;
}
