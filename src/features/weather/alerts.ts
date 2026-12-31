/**
 * Weather worth warning about on a reporting trip, read from the daily forecast: storms, ice, heavy snow
 * or rain, extreme heat or cold, damaging wind, and big swings in temperature from one day to the next.
 * Official US warnings come separately from the NWS; both become one list of alerts for the places and days
 * she will be somewhere, each with why it matters on the road. Thresholds follow common NWS warning criteria,
 * rounded. Unit tested in tests/unit/weather-alerts.test.ts.
 */
import { zonedInstant } from "@/features/calendar/model";
import type { OfficialAlert } from "@/lib/nws/client";
import type { DayForecast } from "@/lib/open-meteo/types";

type AlertKind =
  | "hail"
  | "thunderstorm"
  | "freezingRain"
  | "heavySnow"
  | "heavyRain"
  | "extremeHeat"
  | "extremeCold"
  | "highWind"
  | "tempSwing";

/** "severe" can stop travel (flights, roads); "warning" is worth planning around. */
type AlertLevel = "severe" | "warning";

/** A change in the day's high or low from the day before this big (°C) is a swing to pack for. */
const SWING_C = 12;

export interface ForecastAlert {
  day: string;
  kind: AlertKind;
  level: AlertLevel;
}

function dayAlerts(d: DayForecast, before?: DayForecast): ForecastAlert[] {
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
  if (before && Math.max(Math.abs(d.maxC - before.maxC), Math.abs(d.minC - before.minC)) >= SWING_C)
    add("tempSwing", "warning");
  return out;
}

/** Alerts for each forecast day (a swing against the day before it), severe first within a day. */
export function forecastAlerts(days: DayForecast[]): ForecastAlert[] {
  return days.flatMap((d, i) => {
    const before = days[i - 1];
    const prior = before && Date.parse(d.date) - Date.parse(before.date) === 86_400_000 ? before : undefined;
    return dayAlerts(d, prior).sort((a, b) => (a.level === b.level ? 0 : a.level === "severe" ? -1 : 1));
  });
}

/** Why an alert matters on the road, as one of the reasons the app explains. */
export type AlertReason = AlertKind | "flood" | "fog" | "tropical" | "official";

/** The reason behind an official NWS alert, from its event name ("Winter Storm Warning": snow). */
export function officialReason(event: string): AlertReason {
  const e = event.toLowerCase();
  if (/hurricane|tropical|typhoon|storm surge/.test(e)) return "tropical";
  if (/ice storm|freezing (rain|drizzle|spray)|sleet/.test(e)) return "freezingRain";
  if (/winter|blizzard|snow|lake effect/.test(e)) return "heavySnow";
  if (/tornado|thunderstorm/.test(e)) return "thunderstorm";
  if (/flood/.test(e)) return "flood";
  if (/heat/.test(e)) return "extremeHeat";
  if (/cold|chill|freeze|frost/.test(e)) return "extremeCold";
  if (/wind|gale|dust/.test(e)) return "highWind";
  if (/fog|smoke|air quality|visibility/.test(e)) return "fog";
  return "official";
}

/** A place she will be, and the days she will be there, with its weather. */
export interface AlertPlace {
  /** English city name, e.g. "Boston". */
  city: string;
  lat: number;
  lon: number;
  timeZone: string;
  /** The days she is there, `YYYY-MM-DD`, in order. */
  days: string[];
  /** The daily forecast there (more days than hers are fine: a swing looks at the day before). */
  forecast: DayForecast[];
  official: OfficialAlert[];
}

/** One weather alert for her plans: where, on which of her days, how bad, and why it matters. */
export interface WeatherAlert {
  /** Stable across visits and devices, for the notifications' read state: "weather:…". */
  key: string;
  city: string;
  timeZone: string;
  /** Her days it touches, in order. */
  days: string[];
  level: AlertLevel;
  /** A forecast alert's kind; official alerts have their NWS event name instead. */
  kind?: AlertKind;
  event?: string;
  reason: AlertReason;
  /** When an official alert ends (ISO). */
  ends?: string;
}

const LEVEL_ORDER: Record<AlertLevel, number> = { severe: 0, warning: 1 };

/**
 * The alerts for her days at each place: forecast alerts on those days, and official ones in effect on any of
 * them. The same alert seen from two of her plans (a trip and the games on it) is one, with both's days, and
 * an official alert says what the forecast does on its days (a Winter Storm Warning over the heavy snow), so
 * that forecast alert goes. Ordered by first day, severe first.
 */
export function placeAlerts(places: AlertPlace[]): WeatherAlert[] {
  const out = new Map<string, WeatherAlert>();
  /** "<spot>:<day>:<reason>" an official alert covers. */
  const official = new Set<string>();
  const spotOf = (p: { lat: number; lon: number }) => `${p.lat.toFixed(1)},${p.lon.toFixed(1)}`;
  /** Where each forecast alert is, by key. */
  const spots = new Map<string, string>();
  const add = (alert: WeatherAlert) => {
    const known = out.get(alert.key);
    if (!known) return void out.set(alert.key, alert);
    known.days = [...new Set([...known.days, ...alert.days])].sort();
  };
  for (const place of places) {
    const mine = new Set(place.days);
    const spot = spotOf(place);
    for (const a of forecastAlerts(place.forecast)) {
      if (!mine.has(a.day)) continue;
      const key = `weather:${a.kind}:${a.day}:${spot}`;
      spots.set(key, spot);
      add({
        key,
        city: place.city,
        timeZone: place.timeZone,
        days: [a.day],
        level: a.level,
        kind: a.kind,
        reason: a.kind,
      });
    }
    for (const a of place.official) {
      const starts = Date.parse(a.starts);
      const ends = a.ends ? Date.parse(a.ends) : Infinity;
      const days = place.days.filter((d) => {
        const from = zonedInstant(d, "00:00", place.timeZone);
        return starts < from + 86_400_000 && ends > from;
      });
      if (!days.length) continue;
      const reason = officialReason(a.event);
      for (const d of days) official.add(`${spot}:${d}:${reason}`);
      add({
        key: `weather:nws:${a.id}`,
        city: place.city,
        timeZone: place.timeZone,
        days,
        level: a.severity === "Moderate" ? "warning" : "severe",
        event: a.event,
        reason,
        ends: a.ends,
      });
    }
  }
  return [...out.values()]
    .filter((a) => a.event || !official.has(`${spots.get(a.key)}:${a.days[0]}:${a.reason}`))
    .sort((a, b) => a.days[0].localeCompare(b.days[0]) || LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
}
