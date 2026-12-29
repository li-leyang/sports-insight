import { Mic } from "lucide-react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { cityName, gameNote, teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { formatGameTime } from "@/lib/format";
import type { Game } from "@/lib/nba/types";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { gameSite, gameTimeZone } from "../time";
import { SiteBadge } from "./site-badge";

/** One game from the point of view of `teamId`: opponent, home/away/neutral site, time or result. */
export function GameRow({ game, teamId, locale, t }: { game: Game; teamId: string; locale: Locale; t: Translate }) {
  const isHome = game.home.team.id === teamId;
  const us = isHome ? game.home : game.away;
  const them = isHome ? game.away : game.home;
  const { date, time } = formatGameTime(game.date, locale, gameTimeZone(game));
  const done = game.state === "post";
  const won = done && us.winner;
  const site = gameSite(game, teamId);
  // Neutral sites name the city so she knows where to travel; other notes flag NBA Cup games.
  const where = [
    site === "neutral" && game.venue?.city && cityName(game.venue.city, locale),
    game.note && gameNote(game.note, locale),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className="flex items-center gap-3 border-t border-white/5 py-3 first:border-t-0">
      <div className="w-[6.5rem] shrink-0 text-sm whitespace-nowrap sm:w-28">
        <div className="font-semibold">{date}</div>
        <div className="text-white/50">{done ? t("today.final") : time}</div>
      </div>
      <Link
        href={localePath(locale, `/teams/${them.team.id}`)}
        className="group flex min-w-0 flex-1 items-center gap-2.5"
      >
        <TeamLogo src={them.team.logo} name={them.team.name} size={32} className="shrink-0" />
        <span className="grid min-w-0 gap-1">
          <span className="truncate font-medium group-hover:text-court-300">
            <span className="text-white/40">{isHome || site === "neutral" ? t("common.vs") : t("common.at")}</span>{" "}
            {teamName(them.team, locale, true)}
          </span>
          <span className="flex min-w-0 items-center gap-1.5">
            <SiteBadge site={site} t={t} />
            {where && <span className="truncate text-xs text-white/45">{where}</span>}
          </span>
        </span>
      </Link>
      {done ? (
        <span
          className={cn(
            "shrink-0 rounded-full px-2.5 py-1 text-sm font-bold tabular",
            won ? "bg-mint-400/15 text-mint-400" : "bg-rose-400/15 text-rose-400",
          )}
        >
          {won ? "W" : "L"} {us.score}-{them.score}
        </span>
      ) : (
        <>
          {game.broadcasts[0] && (
            <span className="hidden shrink-0 text-xs text-white/40 sm:block">{game.broadcasts[0]}</span>
          )}
          <Link
            href={localePath(locale, `/games/${game.id}`)}
            aria-label={t("prep.openFor", {
              game: `${teamName(game.away.team, locale, true)} ${t("common.at")} ${teamName(game.home.team, locale, true)}`,
            })}
            title={t("prep.open")}
            className="grid size-9 shrink-0 place-items-center rounded-full bg-white/[0.06] text-white/60 transition hover:bg-court-500/20 hover:text-court-300"
          >
            <Mic className="size-4" />
          </Link>
        </>
      )}
    </li>
  );
}
