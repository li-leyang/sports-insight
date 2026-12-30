import { ChevronRight, Clock } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewTabs } from "@/components/ui/view-tabs";
import { readerTipOff } from "@/features/games/components/game-hero";
import { liveParts } from "@/features/games/status";
import { TeamLogo } from "@/features/teams/components/team-logo";
import type { Locale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import type { Game } from "@/lib/nba/types";
import type { PostgameTabItem } from "../tab";
import { StatusPill } from "./status-pill";

/** The Post-game tab's title and its two views: the games on and coming, and the finished interviews. */
export function PostgameTabHeader({ view, locale, t }: { view: "now" | "archive"; locale: Locale; t: Translate }) {
  return (
    <>
      <PageHeader title={t("postgameTab.title")} subtitle={t("postgameTab.subtitle")} className="mb-5" />
      <div className="mb-6">
        <ViewTabs
          label={t("postgameTab.views")}
          tabs={[
            { href: localePath(locale, "/postgame"), label: t("postgameTab.now"), current: view === "now" },
            {
              href: localePath(locale, "/postgame/archive"),
              label: t("postgameTab.archive"),
              current: view === "archive",
            },
          ]}
        />
      </div>
    </>
  );
}

function Logos({ game }: { game: Game }) {
  return (
    <span className="flex shrink-0 -space-x-2">
      {[game.away.team, game.home.team].map((team) => (
        <span key={team.id} className="grid size-11 place-items-center rounded-xl bg-snow/90 p-1 shadow-lg">
          <TeamLogo src={team.logo} name={team.name} size={36} />
        </span>
      ))}
    </span>
  );
}

const matchup = (game: Game, locale: Locale) => (
  <>
    {teamName(game.away.team, locale, true)} <span className="text-white/40">@</span>{" "}
    {teamName(game.home.team, locale, true)}
  </>
);

/** "第4节 3:12 · GS 98-101 PHX", or "已结束 · GS 107-110 PHX". */
function nowLine(item: PostgameTabItem, locale: Locale, t: Translate): string {
  const { game, now } = item;
  if (!now) return t("postgameTab.started");
  const where =
    now.state === "post"
      ? t("postgameTab.final")
      : (() => {
          const parts = liveParts({ period: now.period, clock: now.clock, statusDetail: now.statusDetail }, locale);
          return parts.clock ? `${parts.period} ${parts.clock}` : parts.period;
        })();
  return `${where} · ${game.away.team.abbreviation} ${now.away}-${now.home} ${game.home.team.abbreviation}`;
}

/** A game on now: the whole card opens its workspace. */
export function LiveGameCard({ item, locale, t }: { item: PostgameTabItem; locale: Locale; t: Translate }) {
  return (
    <li>
      <Link
        href={localePath(locale, `/games/${item.game.id}/postgame`)}
        className="grid gap-3 rounded-[var(--radius-card)] bg-gradient-to-br from-court-500/20 via-ink-800/40 to-sky-400/10 p-4 ring-1 ring-court-400/25 transition hover:ring-court-400/60 sm:p-5"
      >
        <div className="flex items-center gap-3">
          <Logos game={item.game} />
          <div className="grid min-w-0 flex-1">
            <span className="truncate text-lg leading-7 font-bold">{matchup(item.game, locale)}</span>
            <span className="truncate text-sm text-white/65 tabular">{nowLine(item, locale, t)}</span>
          </div>
          <StatusPill status="live" t={t} className="max-sm:hidden" />
        </div>
        <span className="flex h-11 items-center justify-between rounded-full bg-white/[0.08] pr-3 pl-4 text-base font-semibold">
          {t("postgameTab.open")}
          <ChevronRight className="size-5" aria-hidden />
        </span>
      </Link>
    </li>
  );
}

/** A game not started yet (its section says so): shown with its tip-off, not opened until then. */
export function UpcomingRow({ item, timeZone, locale }: { item: PostgameTabItem; timeZone: string; locale: Locale }) {
  return (
    <li className="flex min-h-[4.5rem] items-center gap-3 rounded-2xl bg-white/[0.03] px-3 py-2.5 text-white/60">
      <span className="opacity-60">
        <Logos game={item.game} />
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="truncate text-base font-semibold text-white/80">{matchup(item.game, locale)}</span>
        <span className="flex items-start gap-1.5 text-sm">
          <Clock className="mt-[0.2rem] size-3.5 shrink-0" aria-hidden />
          {readerTipOff(item.game.date, timeZone, locale)}
        </span>
      </span>
    </li>
  );
}

export function PostgameTabSkeleton() {
  return (
    <div className="grid gap-6" aria-busy>
      <Skeleton className="h-36" />
      <div className="grid gap-2">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-[4.5rem]" />
        <Skeleton className="h-[4.5rem]" />
      </div>
    </div>
  );
}

export function SectionTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  return <h2 className={cn("mb-2 px-1 text-sm font-semibold tracking-wide text-white/60", className)}>{children}</h2>;
}
