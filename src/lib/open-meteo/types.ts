/** Simplified weather condition, derived from WMO weather codes. */
export type Condition = "clear" | "partly-cloudy" | "cloudy" | "fog" | "drizzle" | "rain" | "snow" | "storm";

export interface DayForecast {
  /** Local date, `YYYY-MM-DD`. */
  date: string;
  condition: Condition;
  maxC: number;
  minC: number;
  /** Chance of precipitation, 0-100. */
  precipitationChance?: number;
  /** WMO weather code, for severe weather (thunderstorms with hail, freezing rain). */
  code?: number;
  /** Strongest wind gust, km/h. */
  gustKmh?: number;
  /** Rain and showers, mm. */
  rainMm?: number;
  /** Snowfall, cm. */
  snowCm?: number;
}

export interface Forecast {
  timezone: string;
  current?: { temperatureC: number; condition: Condition };
  days: DayForecast[];
}

export interface Place {
  name: string;
  region?: string;
  countryCode?: string;
  lat: number;
  lon: number;
  timezone?: string;
}
