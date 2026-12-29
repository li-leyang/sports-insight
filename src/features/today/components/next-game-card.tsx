import { MapPin, Mic, Tv } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import { gameNote, teamName, venueLine } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { buttonStyles } from "@/components/ui/button";
import { formatBeijingTime, formatGameTime } from "@/lib/format";
import type { Game } from "@/lib/nba/types";
import type { DayForecast } from "@/lib/open-meteo/types";
import { SiteBadge } from "@/features/games/components/site-badge";
import { gameTimeZone } from "@/features/games/time";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { formatTemp, type TempUnit } from "@/features/weather/components/forecast-strip";
import { WeatherIcon } from "@/features/weather/components/weather-icon";
import { Countdown } from "./countdown";

function Side({ team, locale }: { team: Game["home"]["team"]; locale: Locale }) {
  return (
    <Link href={localePath(locale, `/teams/${team.id}`)} className="group flex flex-col items-center gap-2 text-center">
      <span className="grid size-20 place-items-center rounded-3xl bg-snow/90 p-2.5 shadow-xl transition group-hover:scale-105 sm:size-24">
        <TeamLogo src={team.logo} name={team.name} size={72} />
      </span>
      <span className="font-semibold">{teamName(team, locale, true)}</span>
    </Link>
  );
}

export function NextGameCard({
  game,
  weather,
  unit,
  locale,
  t,
  action,
}: {
  game: Game;
  weather?: DayForecast;
  unit: TempUnit;
  locale: Locale;
  t: Translate;
  action?: ReactNode;
}) {
  const { date, time } = formatGameTime(game.date, locale, gameTimeZone(game));
  return (
    <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-court-500/25 via-ink-800/60 to-sky-400/15 p-6 shadow-[var(--shadow-glow)] sm:p-8">
      {/* On phones the title has its own line and the buttons wrap below it, instead of squeezing it. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-wide whitespace-nowrap text-white/60 uppercase">
          {t("today.nextGame")}
        </h2>
        {action}
      </div>
      <div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        <Side team={game.away.team} locale={locale} />
        <div className="text-center">
          <div className="text-3xl font-black text-white/30">@</div>
        </div>
        <Side team={game.home.team} locale={locale} />
      </div>
      <div className="mt-6 text-center">
        <div className="text-2xl font-bold sm:text-3xl">
          {date} · {time}
        </div>
        <div className="mt-1 text-white/60">{formatBeijingTime(game.date, locale)}</div>
        <div className="mt-1 text-lg text-court-300">
          <Countdown iso={game.date} />
        </div>
        <Link
          href={localePath(locale, `/games/${game.id}`)}
          className={buttonStyles({ variant: "secondary", size: "sm", className: "mt-4" })}
        >
          <Mic className="size-4" /> {t("prep.title")}
        </Link>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-sm">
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
        {weather && (
          <span className="flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1.5">
            <WeatherIcon condition={weather.condition} className="size-4" />
            {t(`weather.${weather.condition}`)} · {formatTemp(weather.maxC, unit)} / {formatTemp(weather.minC, unit)}
          </span>
        )}
        {game.broadcasts[0] && (
          <span className="flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1.5">
            <Tv className="size-4 text-white/60" /> {game.broadcasts.slice(0, 2).join(", ")}
          </span>
        )}
      </div>
    </section>
  );
}
