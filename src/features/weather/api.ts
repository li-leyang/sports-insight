import "server-only";

import { teamExtra } from "@/i18n/names";
import { findPlace, getForecast } from "@/lib/open-meteo/client";
import type { DayForecast, Forecast } from "@/lib/open-meteo/types";

/** Forecast at a team's arena. Uses curated coordinates, no lookup needed. */
export async function getArenaForecast(teamId: string): Promise<Forecast | undefined> {
  const arena = teamExtra(teamId);
  return arena ? getForecast(arena.lat, arena.lon).catch(() => undefined) : undefined;
}

/** Forecast for a city typed by her, e.g. "Toronto". Undefined when the city isn't found or weather is down. */
export async function getCityForecast(city: string): Promise<Forecast | undefined> {
  try {
    const place = await findPlace(city);
    return place ? await getForecast(place.lat, place.lon) : undefined;
  } catch {
    return undefined;
  }
}

/** Forecast days between two `YYYY-MM-DD` days inclusive. */
export function daysBetween(forecast: Forecast | undefined, from: string, to: string): DayForecast[] {
  return forecast?.days.filter((d) => d.date >= from && d.date <= to) ?? [];
}
