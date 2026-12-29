import "server-only";

import { gameTimeZone } from "@/features/games/time";
import type { Trip } from "@/features/trips/types";
import { forecastAlerts, type ForecastAlert } from "@/features/weather/alerts";
import { getCityForecast } from "@/features/weather/api";
import { getSeasonDates, getTeamSchedule } from "@/lib/espn/client";
import type { Game, SeasonDate } from "@/lib/nba/types";
import { getOfficialAlerts, type OfficialAlert } from "@/lib/nws/client";
import { getForecast } from "@/lib/open-meteo/client";
import type { DayForecast, Forecast } from "@/lib/open-meteo/types";
import { createClient } from "@/lib/supabase/server";
import { destinationOf } from "./day-tile";
import { holidaysBetween, type HolidayRegion } from "./holidays";
import { curatedKeyDates, type KeyDate } from "./key-dates";
import { buildCalendar, seasonEndYear, type CalendarItem, type UserEvent } from "./model";
import { getMyGames } from "./my-games";
import { gamePlace } from "./places";
import { addDays, buildStays, travelDays, type Stay } from "./stays";

/** Her events overlapping [from, to] (inclusive `YYYY-MM-DD`). */
export async function getEvents(from: string, to: string): Promise<UserEvent[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("events")
    .select("id, title, type, starts_on, start_time, ends_on, location, notes")
    .lte("starts_on", to)
    .or(`ends_on.gte.${from},and(ends_on.is.null,starts_on.gte.${from})`)
    .order("starts_on");
  if (error) throw new Error(`Could not load events: ${error.message}`);
  return data.map((e) => ({
    id: e.id,
    title: e.title,
    type: e.type,
    startsOn: e.starts_on,
    startTime: e.start_time?.slice(0, 5) ?? undefined,
    endsOn: e.ends_on ?? undefined,
    location: e.location ?? undefined,
    notes: e.notes ?? undefined,
  }));
}

/** League dates for the seasons touching [from, to]: curated key dates, else ESPN's season phases. */
async function getLeagueDates(from: string, to: string): Promise<{ keyDates: KeyDate[]; seasonDates: SeasonDate[] }> {
  const years = [...new Set([seasonEndYear(from), seasonEndYear(to)])];
  const keyDates: KeyDate[] = [];
  const seasonDates: SeasonDate[] = [];
  await Promise.all(
    years.map(async (y) => {
      const curated = curatedKeyDates(y);
      if (curated) keyDates.push(...curated);
      else seasonDates.push(...(await getSeasonDates(y).catch(() => [])));
    }),
  );
  return { keyDates, seasonDates };
}

export interface Calendar {
  items: CalendarItem[];
  /** Stays whose weather window overlaps the range. */
  stays: Stay[];
  /** All the games she covers, so the picker can show what's already added. */
  games: Game[];
}

export interface CalendarOptions {
  /** Her home city; games near it need no travel. */
  home?: { lat: number; lon: number };
  /** Which countries' holidays to show. */
  holidays?: HolidayRegion[];
  /** Teams whose whole schedules to show (ESPN ids). */
  teams?: string[];
  /** Her trips, whose flights are travel days. */
  trips?: Trip[];
}

/**
 * The games she covers, her travel days, her events, league key dates and holidays between two days, and the
 * games of the teams she follows on the calendar (which plan no travel).
 */
export async function getCalendar(from: string, to: string, options: CalendarOptions = {}): Promise<Calendar> {
  const [games, events, league, teamGames] = await Promise.all([
    getMyGames(),
    getEvents(from, to),
    getLeagueDates(from, to),
    Promise.all((options.teams ?? []).map((id) => getTeamSchedule(id).catch(() => [] as Game[]))),
  ]);
  const stays = buildStays(games, gamePlace, options.home);
  const items = buildCalendar({
    games: stays.flatMap((s) => s.games),
    teamGames: teamGames.flat(),
    gameTimeZone: (g) => gameTimeZone(g) ?? "America/New_York",
    events,
    travel: travelDays(stays),
    trips: options.trips,
    holidays: holidaysBetween(from, to, options.holidays ?? []),
    ...league,
  });
  return {
    items: items.filter((i) => i.day >= from && i.day <= to),
    stays: stays.filter((s) => s.weatherFrom <= to && s.weatherTo >= from),
    games,
  };
}

export type StayWeather =
  | { status: "past" }
  | { status: "unavailable" }
  | { status: "tooFar"; from: string }
  | { status: "ok"; days: DayForecast[]; alerts: ForecastAlert[]; official: OfficialAlert[] };

/** The forecast reaches about 16 days out; beyond that there is nothing to show yet. */
const FORECAST_DAYS = 15;

/** Weather for a stay's window (two days before the first game to the day after the last), with alerts. */
export async function getStayWeather(stay: Stay, today: string): Promise<StayWeather> {
  if (stay.weatherTo < today) return { status: "past" };
  if (stay.weatherFrom > addDays(today, FORECAST_DAYS)) {
    return { status: "tooFar", from: addDays(stay.weatherFrom, -FORECAST_DAYS) };
  }
  const { lat, lon } = stay.place;
  const [forecast, official] = await Promise.all([
    getForecast(lat, lon).catch(() => undefined),
    getOfficialAlerts(lat, lon),
  ]);
  if (!forecast) return { status: "unavailable" };
  const days = forecast.days.filter((d) => d.date >= stay.weatherFrom && d.date <= stay.weatherTo);
  // Official alerts in effect at some point during the window, in the arena's time zone.
  const windowStart = zonedMidnight(stay.weatherFrom, stay.place.timeZone);
  const windowEnd = zonedMidnight(addDays(stay.weatherTo, 1), stay.place.timeZone);
  return {
    status: "ok",
    days,
    alerts: forecastAlerts(days),
    official: official.filter((a) => Date.parse(a.starts) < windowEnd && (!a.ends || Date.parse(a.ends) > windowStart)),
  };
}

/** Epoch ms of the midnight that starts `day` in a time zone. */
export function zonedMidnight(day: string, timeZone: string): number {
  const utc = Date.parse(`${day}T00:00:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(utc));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return utc - (local - utc);
}

/**
 * The weather where each travel day takes her, by item key, for the travel days the forecast reaches that the
 * stays' own weather doesn't cover: going home (from a trip or a run of games), flights to a trip's city, and
 * travel events with a place. Travel days to a stay take that stay's weather in the view.
 */
export async function getTravelWeather(
  items: CalendarItem[],
  home: { lat: number; lon: number } | undefined,
  today: string,
): Promise<Record<string, DayForecast>> {
  const last = addDays(today, FORECAST_DAYS);
  const wanted = items.flatMap((item) => {
    if (item.kind !== "travel" || item.day < today || item.day > last) return [];
    const to = destinationOf(item);
    if (!to || to.kind === "airport" || (item.travel && to.kind === "city")) return [];
    return [{ item, to }];
  });
  if (!wanted.length) return {};
  const byCity = new Map<string, Promise<Forecast | undefined>>();
  const homeForecast = home ? getForecast(home.lat, home.lon).catch(() => undefined) : Promise.resolve(undefined);
  const forecastFor = (to: NonNullable<ReturnType<typeof destinationOf>>) => {
    if (to.kind !== "city") return homeForecast;
    if (!byCity.has(to.name)) byCity.set(to.name, getCityForecast(to.name));
    return byCity.get(to.name)!;
  };
  const found = await Promise.all(
    wanted.map(async ({ item, to }) => {
      const day = (await forecastFor(to))?.days.find((d) => d.date === item.day);
      return day ? ([item.key, day] as const) : undefined;
    }),
  );
  return Object.fromEntries(found.filter((f) => f !== undefined));
}
