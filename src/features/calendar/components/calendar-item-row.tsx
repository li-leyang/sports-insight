"use client";

import { MapPin, Pencil, Plus, X } from "lucide-react";
import Image from "next/image";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { formatBeijingTime, formatDay, formatGameTime, formatLocalDateTime } from "@/lib/format";
import type { DayForecast } from "@/lib/open-meteo/types";
import { formatTemp, type TempUnit } from "@/features/weather/components/forecast-strip";
import { WeatherIcon } from "@/features/weather/components/weather-icon";
import { cityName, gameNote, teamName } from "@/i18n/names";
import { gameTimeZone } from "@/features/games/time";
import { holidayStyle, kindStyle } from "../kinds";
import { driveBetween, shortDrive } from "../drive";
import type { CalendarItem } from "../model";
import { driveHours, travelLabel } from "./travel-label";
import { dateTimeFormat } from "@/lib/intl";

function formatClock(hhmm: string, locale: "en" | "zh"): string {
  const [h, m] = hhmm.split(":").map(Number);
  return dateTimeFormat(locale === "zh" ? "zh-CN" : "en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2000, 0, 1, h, m)));
}

/**
 * One line in a day's agenda. Tapping an event, a flight or a travel day her games call for calls `onEdit`;
 * games she covers get a remove button when `onRemove` is given, and games of a team she follows an add button
 * when `onAdd` is.
 */
export function CalendarItemRow({
  item,
  forecast,
  unit = "F",
  onEdit,
  onRemove,
  onAdd,
}: {
  item: CalendarItem;
  /** That day's weather where the game is, or where a travel day takes her. */
  forecast?: DayForecast;
  unit?: TempUnit;
  onEdit?: (item: CalendarItem) => void;
  onRemove?: (item: CalendarItem) => void;
  onAdd?: (item: CalendarItem) => void;
}) {
  const { locale, t } = useI18n();
  const style = item.holiday ? { ...kindStyle.holiday, ...holidayStyle[item.holiday.region] } : kindStyle[item.kind];
  const Icon = style.icon;

  let title: string;
  let detail: string | undefined;
  let logos: string[] = [];
  if (item.game) {
    const g = item.game;
    title = `${teamName(g.away.team, locale, true)} @ ${teamName(g.home.team, locale, true)}`;
    detail = [
      g.state === "post"
        ? `${t("today.final")} · ${g.away.score}-${g.home.score}`
        : formatGameTime(g.date, locale, gameTimeZone(g)).time,
      g.neutralSite && t("games.neutral"),
      g.venue?.city && cityName(g.venue.city, locale),
      g.note && gameNote(g.note, locale),
    ]
      .filter(Boolean)
      .join(" · ");
    logos = [g.away.team.logo, g.home.team.logo];
  } else if (item.event) {
    title = item.event.title;
    detail = [
      item.event.startTime ? formatClock(item.event.startTime, locale) : t("calendar.allDay"),
      item.event.location,
    ]
      .filter(Boolean)
      .join(" · ");
  } else if (item.flight) {
    const { flight, trip } = item.flight;
    title = `${flight.fromAirport ?? "?"} → ${flight.toAirport ?? "?"}`;
    detail = [
      [flight.airline, flight.flightNumber].filter(Boolean).join(" "),
      formatLocalDateTime(flight.departsAt, locale).time,
      trip.name,
    ]
      .filter(Boolean)
      .join(" · ");
  } else if (item.travel) {
    const { from, to, toCity, planned } = item.travel;
    title = travelLabel(item.travel, locale, t);
    // A drive between two of her cities, when it's short enough to skip the flight.
    const drive = from && to ? driveBetween(from.place, to.place) : undefined;
    detail = [
      drive &&
        drive.minutes > 0 &&
        shortDrive(drive) &&
        t("calendar.driveAbout", { hours: driveHours(drive.minutes, locale) }),
      toCity && t("calendar.destination.changed"),
      planned
        ? t("calendar.travelDay.movedFrom", { day: formatDay(planned, locale) })
        : to && to.firstDay === item.day
          ? t("calendar.travelSameDay")
          : to
            ? [
                to.games.length === 1 ? t("calendar.oneGame") : t("calendar.stayGames", { n: to.games.length }),
                to.firstDay === to.lastDay
                  ? formatDay(to.firstDay, locale)
                  : t("calendar.stayDays", {
                      from: formatDay(to.firstDay, locale, { weekday: undefined }),
                      to: formatDay(to.lastDay, locale, { weekday: undefined }),
                    }),
              ].join(" · ")
            : !toCity && t("calendar.types.travel"),
    ]
      .filter(Boolean)
      .join(" · ");
  } else if (item.holiday) {
    title = item.holiday[locale];
    detail = t(`calendar.holidayRegions.${item.holiday.region}`);
  } else if (item.keyDate) {
    title = item.keyDate[locale];
    detail = t("calendar.types.key");
  } else {
    title = item.season ? t(`calendar.season.${item.season.milestone}`) : "";
    detail = t("calendar.types.key");
  }

  // What kind of item it is; left out where the detail line already says it (holidays, key dates).
  const badge = item.holiday
    ? t(`calendar.holidayRegions.${item.holiday.region}`)
    : item.kind === "season"
      ? t("calendar.types.key")
      : t(`calendar.types.${item.kind}`);

  const content = (
    <>
      <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl", style.chip)}>
        {logos.length ? (
          <span className="flex -space-x-2">
            {logos.map((src) => (
              <Image key={src} src={src} alt="" width={22} height={22} />
            ))}
          </span>
        ) : (
          <Icon className="size-5" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        {detail && (
          <span className="flex items-center gap-1 truncate text-sm text-white/55">
            {item.event?.location && <MapPin className="size-3.5 shrink-0" />}
            {detail}
          </span>
        )}
        {item.game && item.game.state !== "post" && (
          <span className="block truncate text-sm text-white/55">{formatBeijingTime(item.game.date, locale)}</span>
        )}
        {forecast && (
          <span className="flex flex-wrap items-center gap-x-2 text-sm text-white/70">
            <WeatherIcon condition={forecast.condition} className="size-4 shrink-0" />
            <span className="whitespace-nowrap">
              {t(`weather.${forecast.condition}`)} · {formatTemp(forecast.maxC, unit)} /{" "}
              {formatTemp(forecast.minC, unit)}
            </span>
            {forecast.precipitationChance !== undefined && forecast.precipitationChance >= 30 && (
              <span className="whitespace-nowrap text-sky-400">
                {t("weather.rainChance", { n: forecast.precipitationChance })}
              </span>
            )}
          </span>
        )}
      </span>
      {badge !== detail && (
        <span className={cn("hidden shrink-0 rounded-full px-2.5 py-1 text-xs font-medium sm:block", style.chip)}>
          {badge}
        </span>
      )}
    </>
  );

  const className = "flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition";
  const action =
    item.kind === "game" && onRemove
      ? { run: onRemove, label: t("calendar.removeGame"), Icon: X }
      : item.kind === "teamGame" && onAdd
        ? { run: onAdd, label: t("calendar.addToMyGames"), Icon: Plus }
        : undefined;
  if (action) {
    return (
      <div className="flex items-center gap-1">
        <div className={cn(className, "min-w-0 flex-1")}>{content}</div>
        <button
          type="button"
          onClick={() => action.run(item)}
          aria-label={action.label}
          title={action.label}
          className="grid size-10 shrink-0 place-items-center rounded-full text-white/45 transition hover:bg-white/10 hover:text-white"
        >
          <action.Icon className="size-[18px]" />
        </button>
      </div>
    );
  }
  if (onEdit && (item.travel || item.flight)) {
    // A travel day or a flight: tap to change it, with a pencil saying so.
    const label = item.travel ? t("calendar.travelDay.change") : t("calendar.trip.editFlight");
    return (
      <button
        type="button"
        onClick={() => onEdit(item)}
        aria-label={`${title}, ${label}`}
        title={label}
        className={cn(className, "hover:bg-white/6")}
      >
        {content}
        <Pencil aria-hidden className="size-4 shrink-0 text-white/40" />
      </button>
    );
  }
  return item.event && onEdit ? (
    <button type="button" onClick={() => onEdit(item)} className={cn(className, "hover:bg-white/6")}>
      {content}
    </button>
  ) : (
    <div className={className}>{content}</div>
  );
}
