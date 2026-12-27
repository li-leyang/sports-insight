/**
 * Weather worth warning about on a reporting trip, read from the daily forecast: storms, ice, heavy snow
 * or rain, extreme heat or cold, damaging wind. Official US warnings come separately from the NWS.
 * Thresholds follow common NWS warning criteria, rounded. Unit tested in tests/unit/weather-alerts.test.ts.
 */
import type { DayForecast } from "@/lib/open-meteo/types";

export type AlertKind =
  "hail" | "thunderstorm" | "freezingRain" | "heavySnow" | "heavyRain" | "extremeHeat" | "extremeCold" | "highWind";

/** "severe" can stop travel (flights, roads); "warning" is worth planning around. */
export type AlertLevel = "severe" | "warning";

export interface ForecastAlert {
  day: string;
  kind: AlertKind;
  level: AlertLevel;
}

function dayAlerts(d: DayForecast): ForecastAlert[] {
  const out: ForecastAlert[] = [];
  const add = (kind: AlertKind, level: AlertLevel) => out.push({ day: d.date, kind, level });
  const code = d.code ?? -1;
  if (code === 96 || code === 99) add("hail", "severe");
  else if (code === 95) add("thunderstorm", "warning");
  if ([56, 57, 66, 67].includes(code)) add("freezingRain", "severe");
  const snow = d.snowCm ?? 0;
  if (snow >= 15) add("heavySnow", "severe");
  else if (snow >= 5 || code === 75 || code === 86) add("heavySnow", "warning");
  const rain = d.rainMm ?? 0;
  if (rain >= 50) add("heavyRain", "severe");
  else if (rain >= 25 || code === 65 || code === 82) add("heavyRain", "warning");
  if (d.maxC >= 38) add("extremeHeat", "severe");
  else if (d.maxC >= 35) add("extremeHeat", "warning");
  if (d.minC <= -20) add("extremeCold", "severe");
  else if (d.minC <= -12) add("extremeCold", "warning");
  const gust = d.gustKmh ?? 0;
  if (gust >= 90) add("highWind", "severe");
  else if (gust >= 60) add("highWind", "warning");
  return out;
}

/** Alerts for each forecast day, severe first within a day. */
export function forecastAlerts(days: DayForecast[]): ForecastAlert[] {
  return days.flatMap((d) => dayAlerts(d).sort((a, b) => (a.level === b.level ? 0 : a.level === "severe" ? -1 : 1)));
}
