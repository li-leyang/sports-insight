import type { ReactNode } from "react";
import { MapPin, Tv } from "lucide-react";
import Link from "next/link";
import { intlLocale, type Locale } from "@/i18n/config";
import { gameNote, teamName, venueLine } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { formatBeijingTime } from "@/lib/format";
import type { Game } from "@/lib/nba/types";
import { timeZoneName } from "@/lib/time-zone-name";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { SiteBadge } from "./site-badge";
import { dateTimeFormat } from "@/lib/intl";

/** Tip-off in the reader's time zone, named: "Tue, Dec 29 · 7:30 PM PST" / "12月29日周二 19:30 美西时间". */
export function readerTipOff(iso: string, timeZone: string, locale: Locale): string {
  const at = new Date(iso);
  const tag = intlLocale[locale];
  const date = dateTimeFormat(tag, { weekday: "short", month: "short", day: "numeric", timeZone }).format(at);
  const time = dateTimeFormat(tag, { hour: "numeric", minute: "2-digit", timeZone }).format(at);
  return `${date} · ${time} ${timeZoneName(at, timeZone, locale)}`;
}

function Side({ side, locale, won }: { side: Game["home"]; locale: Locale; won?: boolean }) {
  return (
    <Link
      href={localePath(locale, `/teams/${side.team.id}`)}
      className="group flex min-w-0 flex-col items-center gap-2 text-center"
    >
      <span className="grid size-16 place-items-center rounded-3xl bg-snow/90 p-2 shadow-xl transition group-hover:scale-105 sm:size-20">
        <TeamLogo src={side.team.logo} name={side.team.name} size={60} />
      </span>
      <span className="max-w-full truncate font-semibold group-hover:text-court-300">
        {teamName(side.team, locale, true)}
      </span>
      {side.score !== undefined && (
        <span className={won === false ? "text-2xl font-bold text-white/45 tabular" : "text-2xl font-bold tabular"}>
          {side.score}
        </span>
      )}
    </Link>
  );
}

/** The game at the top of its page: away at home, the tip-off in the reader's time zone, where and on what. */
export function GameHero({
  game,
  timeZone,
  locale,
  t,
  updated,
}: {
  game: Game;
  timeZone: string;
  locale: Locale;
  t: Translate;
  /** When ESPN's game was read, under the details. */
  updated?: ReactNode;
}) {
  const showScore = game.state !== "pre";
  const away = showScore ? game.away : { ...game.away, score: undefined };
  const home = showScore ? game.home : { ...game.home, score: undefined };
  return (
    <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-court-500/25 via-ink-800/60 to-sky-400/15 p-6 shadow-[var(--shadow-glow)] sm:p-8">
      <h1 className="sr-only">
        {teamName(game.away.team, locale)} {t("common.at")} {teamName(game.home.team, locale)}
      </h1>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        <Side side={away} locale={locale} won={showScore ? game.away.winner : undefined} />
        <div className="text-3xl font-black text-white/30">@</div>
        <Side side={home} locale={locale} won={showScore ? game.home.winner : undefined} />
      </div>
      <div className="mt-6 text-center">
        <div className="text-xl font-bold sm:text-2xl">
          {game.state === "post" ? t("today.final") : readerTipOff(game.date, timeZone, locale)}
        </div>
        {game.state !== "post" && <div className="mt-1 text-white/60">{formatBeijingTime(game.date, locale)}</div>}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-sm">
        {(game.neutralSite || game.note) && (
          <span className="flex items-center gap-2 rounded-full bg-black/25 py-1.5 pr-3 pl-1.5">
            {game.neutralSite && <SiteBadge site="neutral" t={t} />}
            {game.note ? gameNote(game.note, locale) : null}
          </span>
        )}
        {game.venue && (
          <span className="flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1.5">
            <MapPin className="size-4 text-white/60" /> {venueLine(game.venue, locale)}
          </span>
        )}
        {game.broadcasts[0] && (
          <span className="flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1.5">
            <Tv className="size-4 text-white/60" /> {game.broadcasts.slice(0, 2).join(", ")}
          </span>
        )}
      </div>
      {updated && <div className="relative mt-4 flex justify-center">{updated}</div>}
    </section>
  );
}
