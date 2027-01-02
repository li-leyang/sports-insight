import { ArrowRight, CalendarPlus, ExternalLink, MapPin, MicVocal } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { SiteBadge } from "@/features/games/components/site-badge";
import { gameTimeZone } from "@/features/games/time";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { Countdown } from "@/features/today/components/countdown";
import type { Locale } from "@/i18n/config";
import { gameNote, teamName, venueLine } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { formatBeijingTime, formatGameTime } from "@/lib/format";
import type { Game } from "@/lib/nba/types";
import type { TabGame } from "../library";
import type { PrepState } from "../tab-model";

const STATE_STYLE: Record<PrepState, string> = {
  none: "bg-white/[0.08] text-white/60",
  writing: "bg-sky-400/15 text-sky-400",
  ready: "bg-mint-400/15 text-mint-400",
  outdated: "bg-gold-400/15 text-gold-400",
  incomplete: "bg-gold-400/15 text-gold-400",
};

/** Where a game's prep stands, as a pill: "No prep", "Ready", "Outdated"… */
function PrepStateBadge({ state, t, className }: { state: PrepState; t: Translate; className?: string }) {
  return (
    <span
      title={t(`prepTab.stateHint.${state}`)}
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap",
        STATE_STYLE[state],
        className,
      )}
    >
      {t(`prepTab.state.${state}`)}
    </span>
  );
}

const chip =
  "flex h-7 min-w-0 items-center gap-1.5 rounded-full bg-black/20 px-2.5 text-xs whitespace-nowrap text-white/70";

function Logos({ game, size }: { game?: Game; size: "sm" | "lg" }) {
  const box = size === "lg" ? "size-14 rounded-2xl p-1.5 sm:size-16" : "size-8 rounded-lg p-1";
  return (
    <span className={cn("flex shrink-0", size === "lg" ? "-space-x-3" : "-space-x-1.5")}>
      {game
        ? [game.away.team, game.home.team].map((team) => (
            <span key={team.id} className={cn("grid place-items-center overflow-hidden bg-snow/90 shadow-lg", box)}>
              <TeamLogo src={team.logo} name={team.name} size={size === "lg" ? 48 : 24} />
            </span>
          ))
        : [0, 1].map((i) => <Skeleton key={i} className={cn("bg-white/[0.08]", box)} />)}
    </span>
  );
}

/**
 * The game the tab centers on: who, when at the arena and in Beijing, how long to go, where, and where its prep
 * stands. Without `game` it is its own skeleton, with every line in the same place.
 */
export function FocusCard({
  focus,
  state,
  locale,
  t,
}: {
  focus?: TabGame & { source: "asked" | "covered" | "league" };
  state?: PrepState;
  locale: Locale;
  t: Translate;
}) {
  const game = focus?.game;
  const when = game && formatGameTime(game.date, locale, gameTimeZone(game));
  const label = !focus
    ? t("prepTab.nextGame")
    : focus.source === "covered"
      ? t("prepTab.nextGame")
      : focus.source === "league"
        ? t("prepTab.leagueGame")
        : t("prepTab.pickedGame");
  const line = (value: ReactNode, skeleton: string, className: string) =>
    value ? (
      <p className={cn("truncate", className)}>{value}</p>
    ) : (
      <p className={cn("relative", className)}>
        {"\u00a0"}
        <Skeleton className={cn("absolute inset-y-[18%] left-0", skeleton)} />
      </p>
    );
  return (
    <section
      aria-label={label}
      aria-busy={!game}
      className="grid gap-4 rounded-[var(--radius-card)] bg-gradient-to-br from-court-500/20 via-ink-800/40 to-sky-400/10 p-5 sm:p-6"
    >
      <div className="flex h-6 items-center justify-between gap-3">
        <h2 className="truncate text-xs font-semibold tracking-wide text-white/55 uppercase">{label}</h2>
        {state ? <PrepStateBadge state={state} t={t} /> : <Skeleton className="h-6 w-16 rounded-full" />}
      </div>
      <div className="flex items-center gap-4">
        <Logos game={game} size="lg" />
        <div className="grid min-w-0 flex-1">
          {line(
            game && (
              <>
                {teamName(game.away.team, locale, true)} <span className="text-white/40">@</span>{" "}
                {teamName(game.home.team, locale, true)}
              </>
            ),
            "w-48",
            "text-xl leading-7 font-bold sm:text-2xl sm:leading-8",
          )}
          {line(when && `${when.date} · ${when.time}`, "w-40", "text-sm leading-5 text-white/70")}
          {line(game && formatBeijingTime(game.date, locale), "w-36", "text-sm leading-5 text-white/50")}
        </div>
        <span className="shrink-0 text-right text-sm font-semibold text-court-300 max-sm:hidden">
          {game ? <Countdown iso={game.date} /> : <Skeleton className="h-5 w-28" />}
        </span>
      </div>
      <div className="flex h-7 gap-1.5 overflow-hidden">
        {game ? (
          <>
            <span className={cn(chip, "shrink-0 font-semibold text-court-300 sm:hidden")}>
              <Countdown iso={game.date} />
            </span>
            {(game.neutralSite || game.note) && (
              <span className={cn(chip, "pl-1 max-sm:hidden")}>
                {game.neutralSite && <SiteBadge site="neutral" t={t} />}
                {game.note && <span className="truncate">{gameNote(game.note, locale)}</span>}
              </span>
            )}
            {game.venue && (
              <span className={cn(chip, "shrink")}>
                <MapPin className="size-3.5 shrink-0 text-white/50" />
                <span className="truncate">{venueLine(game.venue, locale)}</span>
              </span>
            )}
            <Link
              href={localePath(locale, `/games/${game.id}/postgame`)}
              className={cn(chip, "ml-auto shrink-0 font-medium text-court-300 transition hover:bg-black/30")}
            >
              <MicVocal className="size-3.5" />
              {/* Icons only on phones, like the game page's link, so the arena's name has room. */}
              <span className="max-sm:sr-only">{t("postgame.short")}</span>
            </Link>
            <Link
              href={localePath(locale, `/games/${game.id}`)}
              className={cn(chip, "shrink-0 font-medium text-white/80 transition hover:bg-black/30")}
            >
              <span className="max-sm:sr-only">{t("prepTab.gamePage")}</span>
              <ExternalLink className="size-3.5 text-white/50" />
            </Link>
          </>
        ) : (
          <>
            <Skeleton className="h-7 w-24 rounded-full" />
            <Skeleton className="h-7 w-44 rounded-full" />
          </>
        )}
      </div>
    </section>
  );
}

const tile = "flex h-[7.5rem] w-[15rem] shrink-0 snap-start flex-col justify-between rounded-2xl p-3.5 lg:w-auto";

/** A game after the one the tab centers on: when, who, and where its prep stands, opening it on the tab. */
function GameTile({ item, locale, t }: { item: TabGame; locale: Locale; t: Translate }) {
  const { game, state } = item;
  const when = formatGameTime(game.date, locale, gameTimeZone(game));
  const matchup = `${teamName(game.away.team, locale, true)} @ ${teamName(game.home.team, locale, true)}`;
  const action = state === "none" ? t("prepTab.write") : state === "outdated" ? t("prepTab.update") : t("prepTab.open");
  return (
    <li className="contents">
      <Link
        href={localePath(locale, `/prep?game=${game.id}`)}
        scroll={false}
        aria-label={t("prepTab.rowLabel", { game: matchup, state: t(`prepTab.state.${state}`) })}
        className={cn(tile, "glass transition hover:bg-white/[0.08]")}
      >
        <span className="truncate text-xs font-medium text-white/55">
          {when.date} · {when.time}
        </span>
        <span className="flex min-w-0 items-center gap-2.5">
          <Logos game={game} size="sm" />
          <span className="truncate font-semibold">{matchup}</span>
        </span>
        <span className="flex items-center justify-between gap-2">
          <PrepStateBadge state={state} t={t} />
          <span className="flex items-center gap-1 text-xs font-semibold text-court-300">
            {action}
            <ArrowRight className="size-3.5" />
          </span>
        </span>
      </Link>
    </li>
  );
}

/**
 * The next few games after it, as tiles in one row (scrolling sideways on phones), so the section is the same
 * height whatever it holds. With no games of her own, a first tile says the list is the NBA schedule's.
 */
export function ComingUp({
  items,
  coversAny,
  locale,
  t,
}: {
  /** Undefined while loading. */
  items?: TabGame[];
  coversAny?: boolean;
  locale: Locale;
  t: Translate;
}) {
  const league = items !== undefined && !coversAny;
  return (
    <section aria-label={league ? t("prepTab.comingUpLeague") : t("prepTab.comingUp")} aria-busy={!items}>
      <h2 className="mb-2.5 h-5 text-sm font-semibold tracking-wide text-white/60 uppercase">
        {league ? t("prepTab.comingUpLeague") : t("prepTab.comingUp")}
      </h2>
      <ul className="-mx-4 flex snap-x scroll-px-4 [scrollbar-width:none] gap-3 overflow-x-auto px-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
        {items === undefined
          ? [0, 1, 2, 3].map((i) => (
              <li key={i} className="contents">
                <Skeleton className={tile} />
              </li>
            ))
          : [
              league && (
                <li key="league" className="contents">
                  <div className={cn(tile, "bg-white/[0.04]")}>
                    <p className="grid gap-0.5 text-sm/5">
                      <span className="truncate font-semibold">{t("prepTab.noCoveredTitle")}</span>
                      <span className="line-clamp-2 text-white/60">{t("prepTab.noCoveredBody")}</span>
                    </p>
                    <Link
                      href={localePath(locale, "/calendar")}
                      className="hover:text-court-200 flex items-center gap-1.5 text-xs font-semibold text-court-300"
                    >
                      <CalendarPlus className="size-3.5" />
                      {t("prepTab.addGames")}
                    </Link>
                  </div>
                </li>
              ),
              ...items
                .slice(0, league ? 3 : 4)
                .map((item) => <GameTile key={item.game.id} item={item} locale={locale} t={t} />),
              items.length === 0 && !league && (
                <li key="empty" className="contents">
                  <p
                    className={cn(tile, "justify-center bg-white/[0.04] text-sm text-white/50 lg:col-span-4 lg:w-auto")}
                  >
                    {t("prepTab.comingUpEmpty")}
                  </p>
                </li>
              ),
            ]}
      </ul>
    </section>
  );
}
