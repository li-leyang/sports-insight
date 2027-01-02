import { ArrowRight, BedDouble, CalendarDays, MapPin, Mic, PlaneTakeoff, Tv } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarItemRow } from "@/features/calendar/components/calendar-item-row";
import { ChangesUnavailable } from "@/features/calendar/components/changes-unavailable";
import type { CalendarItem } from "@/features/calendar/model";
import { SiteBadge } from "@/features/games/components/site-badge";
import { gameTimeZone } from "@/features/games/time";
import { TeamLogo } from "@/features/teams/components/team-logo";
import type { Trip } from "@/features/trips/types";
import { formatTemp, type TempUnit } from "@/features/weather/components/forecast-strip";
import { WeatherIcon } from "@/features/weather/components/weather-icon";
import type { Locale } from "@/i18n/config";
import { gameNote, teamName, venueLine } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { formatBeijingTime, formatDay, formatGameTime, formatLocalDateTime } from "@/lib/format";
import type { Game } from "@/lib/nba/types";
import type { DayForecast } from "@/lib/open-meteo/types";
import { Countdown } from "./countdown";

const chip = "flex min-w-0 items-center gap-1.5 rounded-full bg-black/20 px-2.5 py-1 text-xs text-white/70";
/**
 * The weather chip is read after the strip (src/app/[locale]/(app)/page.tsx) and keeps one width, loaded or
 * not, so the chips after it never move or wrap when it comes in. Wide enough for "-12° / -20°".
 */
const weatherChip = `${chip} w-[6.5rem] shrink-0 justify-center whitespace-nowrap`;

/** The forecast high and low where the game is played. */
export function WeatherChip({ weather, unit }: { weather: DayForecast; unit: TempUnit }) {
  return (
    <span className={weatherChip}>
      <WeatherIcon condition={weather.condition} className="size-3.5 shrink-0" />
      {formatTemp(weather.maxC, unit)} / {formatTemp(weather.minC, unit)}
    </span>
  );
}

/** The weather chip's place while the forecast is read. */
export function WeatherChipPlaceholder() {
  return (
    <span aria-hidden className={weatherChip}>
      <span className="h-4 w-full animate-pulse rounded-full bg-white/[0.08]" />
    </span>
  );
}

/** Her next game, in a line: who, when (and in Beijing), how long to go, where, the weather and its pregame prep. */
function NextGame({
  game,
  weather,
  milestones,
  locale,
  t,
}: {
  game: Game;
  weather?: ReactNode;
  milestones?: ReactNode;
  locale: Locale;
  t: Translate;
}) {
  const { date, time } = formatGameTime(game.date, locale, gameTimeZone(game));
  const side = (s: Game["home"]) => (
    <Link href={localePath(locale, `/teams/${s.team.id}`)} className="hover:text-court-300">
      {teamName(s.team, locale, true)}
    </Link>
  );
  return (
    <section
      aria-label={t("today.nextGame")}
      className="grid gap-2.5 rounded-2xl bg-gradient-to-br from-court-500/20 via-ink-800/40 to-sky-400/10 p-3 sm:p-4"
    >
      <div className="flex items-center gap-3">
        <span className="flex shrink-0 -space-x-2">
          {[game.away.team, game.home.team].map((team) => (
            <span key={team.id} className="grid size-10 place-items-center rounded-xl bg-snow/90 p-1 shadow-lg">
              <TeamLogo src={team.logo} name={team.name} size={30} />
            </span>
          ))}
        </span>
        <div className="grid min-w-0 flex-1 leading-tight">
          {/* Phones put the countdown on this line, so the teams and the time keep the width they need. */}
          <span className="flex items-baseline justify-between gap-2 text-xs font-semibold tracking-wide text-white/50 uppercase">
            <span className="truncate">{t("brief.nextGame")}</span>
            <span className="shrink-0 tracking-normal text-court-300 normal-case sm:hidden">
              <Countdown iso={game.date} />
            </span>
          </span>
          <span className="truncate font-semibold">
            {side(game.away)} <span className="text-white/40">@</span> {side(game.home)}
          </span>
          <span className="truncate text-sm text-white/65">
            {date} · {time}
          </span>
        </div>
        <span className="shrink-0 text-right text-sm font-semibold text-court-300 max-sm:hidden">
          <Countdown iso={game.date} />
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {(game.neutralSite || game.note) && (
          <span className={`${chip} pl-1`}>
            {game.neutralSite && <SiteBadge site="neutral" t={t} />}
            {game.note && <span className="truncate">{gameNote(game.note, locale)}</span>}
          </span>
        )}
        <span className={chip}>{formatBeijingTime(game.date, locale)}</span>
        {game.venue && (
          <span className={`${chip} max-sm:hidden`}>
            <MapPin className="size-3.5 shrink-0 text-white/50" />
            <span className="truncate">{venueLine(game.venue, locale)}</span>
          </span>
        )}
        {weather}
        {game.broadcasts[0] && (
          <span className={`${chip} max-sm:hidden`}>
            <Tv className="size-3.5 text-white/50" /> {game.broadcasts.slice(0, 2).join(", ")}
          </span>
        )}
        <Link
          href={localePath(locale, `/games/${game.id}`)}
          className={`${chip} hover:text-court-200 bg-court-500/15 font-medium text-court-300 transition hover:bg-court-500/25`}
        >
          <Mic className="size-3.5 shrink-0" /> {t("prep.title")}
        </Link>
        <Link
          href={localePath(locale, "/prep")}
          aria-label={t("prepTab.openTab")}
          className={`${chip} font-medium transition hover:bg-black/30 hover:text-white max-sm:hidden`}
        >
          {t("nav.prep")}
          <ArrowRight className="size-3.5 shrink-0" />
        </Link>
      </div>
      {milestones}
    </section>
  );
}

/**
 * My day, compact: the next game she covers, today's flights and tonight's hotel, and what comes next on her
 * calendar (tablets and up; phones keep the strip short so the top stories show without scrolling: no title, and
 * with no game yet just the buttons, which say what to do).
 */
export function MyDayStrip({
  game,
  weather,
  milestones,
  travel,
  trips,
  upcoming,
  today,
  action,
  changesFailed = false,
  locale,
  t,
}: {
  game?: Game;
  /** The next game's weather chip (`WeatherChip`, or its placeholder while the forecast is read). */
  weather?: ReactNode;
  /** The next game's milestones in reach (streamed in, the same height loaded or not). */
  milestones?: ReactNode;
  /** Travel days worked out from her games, for today. */
  travel: CalendarItem[];
  trips: Trip[];
  upcoming: CalendarItem[];
  today: string;
  action: ReactNode;
  /** Her changes to the travel days couldn't be read: the travel shown is what her games call for. */
  changesFailed?: boolean;
  locale: Locale;
  t: Translate;
}) {
  const flights = trips.flatMap((trip) => trip.flights.filter((f) => f.departsAt.startsWith(today)));
  const hotels = trips.flatMap((trip) => trip.hotels.filter((h) => h.checkIn <= today && today < h.checkOut));
  const hasTravel = travel.length + flights.length + hotels.length > 0;
  return (
    <section aria-label={t("brief.myDay")} className="grid gap-3 rounded-[var(--radius-card)] glass p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide whitespace-nowrap text-white/60 uppercase max-sm:sr-only">
          <CalendarDays className="size-4" />
          {t("brief.myDay")}
        </h2>
        {action}
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {game ? (
          <NextGame game={game} weather={weather} milestones={milestones} locale={locale} t={t} />
        ) : (
          <p className="flex items-center self-stretch rounded-2xl bg-white/[0.04] p-3 text-sm text-white/55 max-sm:hidden">
            {t("today.noNextGameBody")}
          </p>
        )}
        <div className="grid gap-2">
          {changesFailed && <ChangesUnavailable t={t} className="px-3 py-2 text-xs" />}
          {hasTravel && (
            <ul className="flex flex-wrap gap-1.5" aria-label={t("brief.travel")}>
              {travel.map((item) => (
                <li key={item.key} className="w-full rounded-2xl bg-sky-400/[0.08] px-0.5">
                  <CalendarItemRow item={item} />
                </li>
              ))}
              {flights.map((f) => (
                <li key={f.id} className={`${chip} bg-sky-400/10 text-sky-200`}>
                  <PlaneTakeoff className="size-3.5 shrink-0" />
                  <span className="truncate">
                    {f.fromAirport ?? "?"} → {f.toAirport ?? "?"} · {formatLocalDateTime(f.departsAt, locale).time}
                    {f.flightNumber && ` · ${[f.airline, f.flightNumber].filter(Boolean).join(" ")}`}
                  </span>
                </li>
              ))}
              {hotels.map((h) => (
                <li key={h.id} className={`${chip} bg-violet-400/10 text-violet-200`}>
                  <BedDouble className="size-3.5 shrink-0" />
                  <span className="truncate">
                    {t("today.hotelTonight")} · {h.name}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {upcoming.length > 0 ? (
            <div className="max-sm:hidden">
              <h3 className="mb-1 text-xs font-semibold tracking-wide text-white/45 uppercase">
                {t("brief.comingUp")}
              </h3>
              <ul className="grid gap-0.5">
                {upcoming.map((item) => (
                  <li key={item.key} className="flex items-center gap-2">
                    <span className="w-12 shrink-0 text-xs leading-tight font-medium text-white/50">
                      {formatDay(item.day, locale, { weekday: undefined })}
                    </span>
                    <div className="min-w-0 flex-1">
                      <CalendarItemRow item={item} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            !hasTravel && <p className="text-sm text-white/45 max-sm:hidden">{t("brief.myDayEmpty")}</p>
          )}
          <div className="flex items-center gap-4 sm:hidden">
            <Link
              href={localePath(locale, "/calendar")}
              className="text-xs font-medium text-court-300 hover:text-court-400"
            >
              {t("brief.comingUp")} →
            </Link>
            {game && (
              <Link
                href={localePath(locale, "/prep")}
                aria-label={t("prepTab.openTab")}
                className="text-xs font-medium text-court-300 hover:text-court-400"
              >
                {t("nav.prep")} →
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
