import { Archive, ChevronLeft, ExternalLink, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { GameHero, readerTipOff } from "@/features/games/components/game-hero";
import type { ResultView } from "@/features/prep/components/prep-result";
import { PrepResult } from "@/features/prep/components/prep-result";
import { getLibrary } from "@/features/prep/library";
import { modelName } from "@/features/prep/provider";
import { loadGamePreps, type PrepSummary, type SavedPrep } from "@/features/prep/store";
import { isOver } from "@/features/prep/tab-model";
import { intlLocale, type Locale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { getGame } from "@/lib/espn/client";
import { getTimeZone } from "@/lib/time-zone";
import { dateTimeFormat } from "@/lib/intl";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("prepTab.archive")} · ${t("prepTab.title")}` };
}

/** One archived prep, read only: the game as it ended, the prep with its copy buttons, and its other versions. */
export default async function ArchivedPrepPage({ params }: PageProps<"/[locale]/prep/archive/[id]">) {
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  return (
    <div className="grid grid-cols-1 gap-6">
      <Link
        href={localePath(locale, "/prep/archive")}
        className="flex w-fit items-center gap-1 text-sm font-medium text-white/60 transition hover:text-white"
      >
        <ChevronLeft className="size-4" />
        <Archive className="size-4" />
        {t("prepTab.backToArchive")}
      </Link>
      <Suspense fallback={<ArchivedSkeleton />}>
        <ArchivedPrep params={params} />
      </Suspense>
    </div>
  );
}

function ArchivedSkeleton() {
  return (
    <>
      <Skeleton className="h-72 rounded-[2rem]" />
      <Skeleton className="h-28" />
      <Skeleton className="h-96" />
    </>
  );
}

/** What the result shows of a saved prep: everything, finished. */
function savedView(prep: SavedPrep): ResultView {
  return {
    content: prep.content,
    sources: prep.sources,
    knownUrls: prep.knownUrls,
    searches: prep.searches,
    phase: prep.status === "running" ? "partial" : prep.status,
    reason: prep.error ?? (prep.status === "running" ? "interrupted" : undefined),
    createdAt: prep.createdAt,
    model: prep.model,
    webSearch: prep.webSearch,
  };
}

const stamp = (iso: string, timeZone: string, locale: Locale) =>
  dateTimeFormat(intlLocale[locale], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));

function settingsLine(prep: PrepSummary, t: Translate): string {
  return [
    prep.input.length === "all" ? t("prep.lengthAll") : prep.input.length,
    t(`prep.tones.${prep.input.tone}`),
    prep.input.toneNote,
    prep.input.interviewees.map((w) => t(`prep.who.${w}`)).join(" / "),
    prep.model && modelName(prep.model),
  ]
    .filter(Boolean)
    .join(" · ");
}

async function ArchivedPrep({ params }: Pick<PageProps<"/[locale]/prep/archive/[id]">, "params">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [library, timeZone, locale, t] = await Promise.all([getLibrary(), getTimeZone(), getLocale(), getT()]);
  const gameId = typeof library === "object" ? library.gameOf.get(id) : undefined;
  if (!gameId) notFound();
  const [data, game] = await Promise.all([loadGamePreps(gameId, id), getGame(gameId).catch(() => null)]);
  // Still to come or on: it isn't archived yet, so it opens on the tab, where it can be written again.
  if (game && !isOver(game)) redirect(localePath(locale, `/prep?prep=${id}`));
  if (!data || data.open?.id !== id) notFound();
  const open = data.open;
  return (
    <>
      {game ? (
        <GameHero game={game} timeZone={timeZone} locale={locale} t={t} />
      ) : (
        <h1 className="text-2xl font-bold">{t("prepTab.unknownGame", { id: gameId })}</h1>
      )}
      <Card className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm font-semibold tracking-wide text-white/60 uppercase">
            <Lock className="size-4" />
            {t("prepTab.readOnly")}
          </span>
          {game && (
            <Link
              href={localePath(locale, `/games/${game.id}`)}
              className="flex items-center gap-1.5 text-sm font-medium text-white/70 transition hover:text-white"
            >
              {t("prepTab.gamePage")}
              <ExternalLink className="size-3.5 text-white/50" />
            </Link>
          )}
        </div>
        {data.list.length > 1 && (
          <nav aria-label={t("prepTab.versions", { n: data.list.length })} className="grid gap-2">
            <h2 className="text-xs font-semibold tracking-wide text-white/45 uppercase">
              {t("prepTab.versions", { n: data.list.length })}
            </h2>
            <ul className="flex flex-wrap gap-1.5">
              {data.list.map((item) => (
                <li key={item.id}>
                  <Link
                    href={localePath(locale, `/prep/archive/${item.id}`)}
                    aria-current={item.id === open.id ? "page" : undefined}
                    className={cn(
                      "inline-flex h-9 items-center rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition",
                      item.id === open.id
                        ? "bg-white text-ink-950"
                        : "bg-white/[0.06] text-white/70 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    {stamp(item.createdAt, timeZone, locale)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <dl className="grid gap-3 text-sm">
          {game && (
            <div className="grid gap-1">
              <dt className="text-xs font-semibold tracking-wide text-white/45 uppercase">{t("prepTab.played")}</dt>
              <dd className="text-white/80">{readerTipOff(game.date, timeZone, locale)}</dd>
            </div>
          )}
          <div className="grid gap-1">
            <dt className="text-xs font-semibold tracking-wide text-white/45 uppercase">{t("prepTab.settings")}</dt>
            <dd className="text-white/80">{settingsLine(open, t)}</dd>
          </div>
          {open.input.notes && (
            <div className="grid gap-1">
              <dt className="text-xs font-semibold tracking-wide text-white/45 uppercase">{t("prepTab.yourNotes")}</dt>
              <dd className="whitespace-pre-line text-white/80">{open.input.notes}</dd>
            </div>
          )}
        </dl>
      </Card>
      <PrepResult view={savedView(open)} timeZone={timeZone} check={{ verification: open.verification }} />
    </>
  );
}
