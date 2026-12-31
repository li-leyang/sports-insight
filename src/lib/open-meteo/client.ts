/**
 * Open-Meteo adapter (free, no API key). The only module that knows Open-Meteo URLs.
 * Results are kept in the shared cache, so a new serverless instance doesn't look a city up again.
 */
import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { mapForecast, mapGeocode, rawForecast, rawGeocode } from "./mappers";
import type { Forecast, Place } from "./types";

// The end-to-end tests point these at a stand-in (tests/e2e/mock-ai.mjs) with weather they script.
const FORECAST = process.env.OPEN_METEO_FORECAST_URL || "https://api.open-meteo.com/v1/forecast";
const GEOCODE = process.env.OPEN_METEO_GEOCODE_URL || "https://geocoding-api.open-meteo.com/v1/search";

export async function getForecast(lat: number, lon: number): Promise<Forecast> {
  "use cache: remote";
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
  // Weather is extra on every page that shows it, so a slow answer gives up rather than hold the page.
  const res = await patientFetch(`${FORECAST}?${params}`, 2, 2500);
  if (!res.ok) throw new Error(`Weather request failed (${res.status})`);
  return mapForecast(rawForecast.parse(await res.json()));
}

/** Finds a city by name, e.g. "Toronto" or "Paris". Returns undefined when nothing matches. */
export async function findPlace(name: string): Promise<Place | undefined> {
  "use cache: remote";
  cacheLife("weeks");
  const params = new URLSearchParams({ name, count: "1", language: "en", format: "json" });
  const res = await patientFetch(`${GEOCODE}?${params}`);
  if (!res.ok) throw new Error(`Place lookup failed (${res.status})`);
  return mapGeocode(rawGeocode.parse(await res.json()));
}

/**
 * Fetch that gives up on a slow connection after `timeout` ms (5 seconds) and tries once more on a timeout,
 * network error or server error, so a hiccup at Open-Meteo doesn't leave someone waiting or failing.
 */
async function patientFetch(url: string, attempts = 2, timeout = 5000): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
      if (res.status < 500 || attempt >= attempts) return res;
    } catch (error) {
      if (attempt >= attempts) throw error;
    }
  }
}
