import type { Locale } from "@/i18n/config";
import type { Translate } from "@/i18n/translator";
import { formatDay } from "@/lib/format";
import { toFahrenheit } from "@/lib/open-meteo/mappers";
import type { DayForecast } from "@/lib/open-meteo/types";
import { WeatherIcon } from "./weather-icon";

export type TempUnit = "C" | "F";

export function formatTemp(c: number, unit: TempUnit): string {
  return `${unit === "F" ? toFahrenheit(c) : c}°`;
}

/** Horizontally scrolling day-by-day forecast. */
export function ForecastStrip({
  days,
  unit,
  locale,
  t,
}: {
  days: DayForecast[];
  unit: TempUnit;
  locale: Locale;
  t: Translate;
}) {
  if (!days.length) return <p className="text-sm text-white/45">{t("weather.tooFar")}</p>;
  return (
    <ul className="-mx-1 scrollbar-none flex gap-2 overflow-x-auto px-1 pb-1">
      {days.map((d) => (
        <li
          key={d.date}
          className="flex min-w-[4.75rem] flex-col items-center gap-1 rounded-2xl bg-white/[0.05] px-2 py-3 text-center"
        >
          <span className="text-xs whitespace-nowrap text-white/55">
            {formatDay(d.date, locale, { month: "numeric" })}
          </span>
          <WeatherIcon condition={d.condition} className="my-1 size-7" />
          <span className="sr-only">{t(`weather.${d.condition}`)}</span>
          <span className="text-sm font-semibold tabular">
            {formatTemp(d.maxC, unit)} <span className="font-normal text-white/45">{formatTemp(d.minC, unit)}</span>
          </span>
          {d.precipitationChance !== undefined && d.precipitationChance >= 30 && (
            <span className="text-[11px] text-sky-400 tabular">{d.precipitationChance}%</span>
          )}
        </li>
      ))}
    </ul>
  );
}
