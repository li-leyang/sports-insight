import { z } from "zod";
import type { Condition, DayForecast, Forecast, Place } from "./types";

export const rawForecast = z.object({
  timezone: z.string(),
  current: z.object({ temperature_2m: z.number(), weather_code: z.number() }).optional(),
  daily: z.object({
    time: z.array(z.string()),
    weather_code: z.array(z.number().nullable()),
    temperature_2m_max: z.array(z.number().nullable()),
    temperature_2m_min: z.array(z.number().nullable()),
    precipitation_probability_max: z.array(z.number().nullable()).optional(),
    wind_gusts_10m_max: z.array(z.number().nullable()).optional(),
    rain_sum: z.array(z.number().nullable()).optional(),
    showers_sum: z.array(z.number().nullable()).optional(),
    snowfall_sum: z.array(z.number().nullable()).optional(),
  }),
});

export const rawGeocode = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        timezone: z.string().optional(),
        country_code: z.string().optional(),
        admin1: z.string().optional(),
      }),
    )
    .optional(),
});

/** Maps a WMO weather code (https://open-meteo.com/en/docs) to a simple condition. */
export function conditionFromCode(code: number): Condition {
  if (code === 0 || code === 1) return "clear";
  if (code === 2) return "partly-cloudy";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95) return "storm";
  return "cloudy";
}

export function mapForecast(raw: z.infer<typeof rawForecast>): Forecast {
  const d = raw.daily;
  const days: DayForecast[] = d.time.flatMap((date, i) => {
    const code = d.weather_code[i];
    const maxC = d.temperature_2m_max[i];
    const minC = d.temperature_2m_min[i];
    // The last forecast day is often incomplete; skip days with missing values.
    if (code == null || maxC == null || minC == null) return [];
    return [
      {
        date,
        condition: conditionFromCode(code),
        maxC: Math.round(maxC),
        minC: Math.round(minC),
        precipitationChance: d.precipitation_probability_max?.[i] ?? undefined,
        code,
        gustKmh: d.wind_gusts_10m_max?.[i] ?? undefined,
        rainMm:
          d.rain_sum?.[i] == null && d.showers_sum?.[i] == null
            ? undefined
            : (d.rain_sum?.[i] ?? 0) + (d.showers_sum?.[i] ?? 0),
        snowCm: d.snowfall_sum?.[i] ?? undefined,
      },
    ];
  });
  return {
    timezone: raw.timezone,
    current: raw.current
      ? { temperatureC: Math.round(raw.current.temperature_2m), condition: conditionFromCode(raw.current.weather_code) }
      : undefined,
    days,
  };
}

export function mapGeocode(raw: z.infer<typeof rawGeocode>): Place | undefined {
  const r = raw.results?.[0];
  if (!r) return undefined;
  return {
    name: r.name,
    region: r.admin1,
    countryCode: r.country_code,
    lat: r.latitude,
    lon: r.longitude,
    timezone: r.timezone,
  };
}

/** Celsius to Fahrenheit, rounded. */
export function toFahrenheit(c: number): number {
  return Math.round((c * 9) / 5 + 32);
}
