"use client";

import { AlertTriangle, House, MapPin, ShieldAlert } from "lucide-react";
import { formatTemp, type TempUnit } from "@/features/weather/components/forecast-strip";
import { WeatherIcon } from "@/features/weather/components/weather-icon";
import { nwsEventName } from "@/features/weather/nws-events";
import { useI18n } from "@/i18n/client";
import { intlLocale } from "@/i18n/config";
import { cityName } from "@/i18n/names";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/format";
import type { WeatherAlert } from "@/features/weather/alerts";
import type { StayWeather } from "../api";
import type { Stay } from "../stays";
import { dateTimeFormat } from "@/lib/intl";

/** A trip to one city: its game days, the weather from two days before to the day after, and alerts. */
export function StayCard({
  stay,
  weather,
  unit,
  selectedDay,
  shownAbove = [],
}: {
  stay: Stay;
  weather?: StayWeather;
  unit: TempUnit;
  selectedDay?: string;
  /** The day's alerts, shown above with why they matter: not listed again here. */
  shownAbove?: WeatherAlert[];
}) {
  const { locale, t } = useI18n();
  const city = cityName(stay.place.city, locale);
  const range =
    stay.firstDay === stay.lastDay
      ? formatDay(stay.firstDay, locale)
      : t("calendar.stayDays", { from: formatDay(stay.firstDay, locale), to: formatDay(stay.lastDay, locale) });
  const above = new Set(shownAbove.flatMap((a) => (a.event ? [a.key] : a.days.map((d) => `${a.kind}:${d}`))));
  const official = weather?.status === "ok" ? weather.official.filter((a) => !above.has(`weather:nws:${a.id}`)) : [];
  const forecast = weather?.status === "ok" ? weather.alerts.filter((a) => !above.has(`${a.kind}:${a.day}`)) : [];
  const alertDays = new Map<string, "severe" | "warning">();
  if (weather?.status === "ok")
    for (const a of weather.alerts) if (alertDays.get(a.day) !== "severe") alertDays.set(a.day, a.level);

  return (
    <section
      aria-label={stay.atHome ? t("calendar.homeStay", { city }) : t("calendar.stay", { city })}
      className="grid grid-cols-1 gap-3 rounded-2xl bg-white/[0.04] p-3 sm:p-4"
    >
      <header className="flex items-start gap-2">
        {stay.atHome ? (
          <House className="mt-0.5 size-4 shrink-0 text-court-300" />
        ) : (
          <MapPin className="mt-0.5 size-4 shrink-0 text-court-300" />
        )}
        <div className="min-w-0">
          <h3 className="font-semibold">
            {stay.atHome ? t("calendar.homeStay", { city }) : t("calendar.stay", { city })}
          </h3>
          <p className="text-sm text-white/55">
            {stay.atHome && <>{t("calendar.noTravel")} · </>}
            {range} ·{" "}
            {stay.games.length === 1 ? t("calendar.oneGame") : t("calendar.stayGames", { n: stay.games.length })}
          </p>
        </div>
      </header>

      {!weather || weather.status === "unavailable" ? (
        <p className="text-sm text-white/45">{t("calendar.weatherUnavailable")}</p>
      ) : weather.status === "past" ? (
        <p className="text-sm text-white/45">{t("calendar.weatherPast")}</p>
      ) : weather.status === "tooFar" ? (
        <p className="text-sm text-white/45">
          {stay.atHome ? t("calendar.weatherGameDay") : t("calendar.weatherWindow")} ·{" "}
          {t("calendar.weatherFrom", { day: formatDay(weather.from, locale) })}
        </p>
      ) : (
        <>
          {official.length + forecast.length > 0 ? (
            <ul aria-label={t("calendar.alertsLabel")} className="grid gap-1.5">
              {official.map((a) => (
                <li
                  key={a.id}
                  className={cn(
                    "flex items-start gap-2 rounded-xl px-3 py-2 text-sm",
                    a.severity === "Moderate" ? "bg-gold-400/12 text-gold-400" : "bg-rose-400/15 text-rose-300",
                  )}
                >
                  <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                  <span className="min-w-0">
                    <span className="font-semibold">{nwsEventName(a.event, locale)}</span>
                    <span className="block text-xs opacity-80">
                      {t("calendar.official")}
                      {a.ends && ` · ${untilLabel(a.ends, stay.place.timeZone, locale)}`}
                    </span>
                  </span>
                </li>
              ))}
              {forecast.map((a) => (
                <li
                  key={`${a.day}-${a.kind}`}
                  className={cn(
                    "flex items-center gap-2 rounded-xl px-3 py-2 text-sm",
                    a.level === "severe" ? "bg-rose-400/15 text-rose-300" : "bg-gold-400/12 text-gold-400",
                  )}
                >
                  <AlertTriangle className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-semibold">{t(`calendar.alertKinds.${a.kind}`)}</span>
                    <span className="opacity-80"> · {formatDay(a.day, locale)}</span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold uppercase opacity-80">
                    {t(`calendar.alertLevels.${a.level}`)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            !shownAbove.length && <p className="text-sm text-mint-400">{t("calendar.noAlerts")}</p>
          )}
          <ul
            aria-label={t("calendar.weatherWindow")}
            className="-mx-1 scrollbar-none flex gap-1.5 overflow-x-auto p-1"
          >
            {weather.days.map((d) => {
              const gameDay = stay.gameDays.includes(d.date);
              const alert = alertDays.get(d.date);
              return (
                <li
                  key={d.date}
                  aria-current={d.date === selectedDay ? "date" : undefined}
                  className={cn(
                    "relative flex min-w-[3.25rem] flex-1 flex-col items-center gap-1 rounded-xl px-1 py-2 text-center",
                    gameDay ? "bg-court-400/12 ring-1 ring-court-400/40" : "bg-white/[0.05]",
                    d.date === selectedDay && "ring-2 ring-white/70",
                  )}
                >
                  {alert && (
                    <AlertTriangle
                      aria-hidden
                      className={cn(
                        "absolute top-1.5 right-1.5 size-3.5",
                        alert === "severe" ? "text-rose-400" : "text-gold-400",
                      )}
                    />
                  )}
                  <span className="grid text-xs leading-tight whitespace-nowrap text-white/55">
                    <span>{formatDay(d.date, locale, { weekday: "short", month: undefined, day: undefined })}</span>
                    <span className="font-semibold text-white/80 tabular">{Number(d.date.slice(8))}</span>
                  </span>
                  <WeatherIcon condition={d.condition} className="size-6" />
                  <span className="sr-only">{t(`weather.${d.condition}`)}</span>
                  <span className="grid text-sm leading-tight font-semibold tabular">
                    {formatTemp(d.maxC, unit)}
                    <span className="font-normal text-white/45">{formatTemp(d.minC, unit)}</span>
                  </span>
                  {gameDay && (
                    <span className="text-[11px] font-semibold text-court-300">{t("calendar.types.game")}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function untilLabel(iso: string, timeZone: string, locale: "en" | "zh"): string {
  const when = dateTimeFormat(intlLocale[locale], {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
  return locale === "zh" ? `至${when}` : `until ${when}`;
}
