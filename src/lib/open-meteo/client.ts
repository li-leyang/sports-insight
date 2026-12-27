/**
 * Open-Meteo adapter (free, no API key). The only module that knows Open-Meteo URLs.
 */
import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { mapForecast, mapGeocode, rawForecast, rawGeocode } from "./mappers";
import type { Forecast, Place } from "./types";

const FORECAST = "https://api.open-meteo.com/v1/forecast";
const GEOCODE = "https://geocoding-api.open-meteo.com/v1/search";

export async function getForecast(lat: number, lon: number): Promise<Forecast> {
  "use cache";
  cacheLife("hours");
  // Round so nearby requests share a cache entry (about 1 km).
  const la = lat.toFixed(2);
  const lo = lon.toFixed(2);
  cacheTag(`weather:${la},${lo}`);
  const params = new URLSearchParams({
    latitude: la,
    longitude: lo,
    current: "temperature_2m,weather_code",
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_gusts_10m_max,rain_sum,showers_sum,snowfall_sum",
    timezone: "auto",
    forecast_days: "16",
  });
  const res = await fetch(`${FORECAST}?${params}`);
  if (!res.ok) throw new Error(`Weather request failed (${res.status})`);
  return mapForecast(rawForecast.parse(await res.json()));
}

/** Finds a city by name, e.g. "Toronto" or "Paris". Returns undefined when nothing matches. */
export async function findPlace(name: string): Promise<Place | undefined> {
  "use cache";
  cacheLife("weeks");
  const params = new URLSearchParams({ name, count: "1", language: "en", format: "json" });
  const res = await fetch(`${GEOCODE}?${params}`);
  if (!res.ok) throw new Error(`Place lookup failed (${res.status})`);
  return mapGeocode(rawGeocode.parse(await res.json()));
}
