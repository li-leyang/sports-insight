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
import { destinationOf, tripSpan } from "./day-tile";
import { holidaysBetween, type HolidayRegion } from "./holidays";
import { curatedKeyDates, type KeyDate } from "./key-dates";
import { buildCalendar, seasonEndYear, zonedInstant, type CalendarItem } from "./model";
import type { HomeCity } from "@/features/profile/api";
import { getMyGames } from "./my-games";
import { gamePlace } from "./places";
import { getEvents, getPlanChanges, loadPlanData } from "./plan";
import type { PlanData } from "./plan-data";
import { addDays, buildStays, stopsOf, travelDays, type Stay, type Stop } from "./stays";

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
  /** The cities she goes on to after a stay, overlapping the range. */
  stops: Stop[];
  /** All the games she covers, so the picker can show what's already added. */
  games: Game[];
  /** Her plans around the range, for the clash checks, when asked for. */
  plan?: PlanData;
  /**
   * Some of her changes (moved travel days, cities after a stay, kept clashes) couldn't be read, so the travel
   * days and clashes are the ones her games call for: the page says so (src/lib/supabase/optional.ts).
   */
  changesFailed: boolean;
}

export interface CalendarOptions {
  /** Her home city; games near it need no travel. */
  home?: HomeCity;
  /** Which countries' holidays to show. */
  holidays?: HolidayRegion[];
  /** Teams whose whole schedules to show (ESPN ids). */
  teams?: string[];
  /** Her trips, whose flights are travel days. */
  trips?: Trip[];
  /** Also load her plans for the clash checks (needs `home`). */
  withPlan?: boolean;
}

/**
 * The games she covers, her travel days, her events, league key dates and holidays between two days, and the
 * games of the teams she follows on the calendar (which plan no travel). For showing them: her changes to the
 * travel days are optional reads (`changesFailed`), her games and events are not.
 */
export async function getCalendar(from: string, to: string, options: CalendarOptions = {}): Promise<Calendar> {
  const [games, events, league, teamGames, { plan, moves, destinations, failed }] = await Promise.all([
    getMyGames(),
    getEvents(from, to),
    getLeagueDates(from, to),
    Promise.all((options.teams ?? []).map((id) => getTeamSchedule(id).catch(() => [] as Game[]))),
    options.withPlan && options.home
      ? loadPlanData(from, to, { home: options.home, trips: options.trips ?? [] }).then(({ plan, changesFailed }) => ({
          plan,
          ...plan,
          failed: changesFailed,
        }))
      : getPlanChanges().then((changes) => ({ plan: undefined, ...changes })),
  ]);
  const stays = buildStays(games, gamePlace, options.home, (options.trips ?? []).map(tripSpan));
  const travel = travelDays(stays, moves, destinations);
  const items = buildCalendar({
    games: stays.flatMap((s) => s.games),
    teamGames: teamGames.flat(),
    gameTimeZone: (g) => gameTimeZone(g) ?? "America/New_York",
    events,
    travel,
    trips: options.trips,
    holidays: holidaysBetween(from, to, options.holidays ?? []),
    ...league,
  });
  return {
    items: items.filter((i) => i.day >= from && i.day <= to),
    stays: stays.filter((s) => s.weatherFrom <= to && s.weatherTo >= from),
    stops: stopsOf(travel).filter((s) => s.from <= to && s.to >= from),
    games,
    plan,
    changesFailed: failed,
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
  const windowStart = zonedInstant(stay.weatherFrom, "00:00", stay.place.timeZone);
  const windowEnd = zonedInstant(addDays(stay.weatherTo, 1), "00:00", stay.place.timeZone);
  return {
    status: "ok",
    days,
    // A swing is against the day before, so the whole forecast is read, then cut to the window.
    alerts: forecastAlerts(forecast.days).filter((a) => a.day >= stay.weatherFrom && a.day <= stay.weatherTo),
    official: official.filter((a) => Date.parse(a.starts) < windowEnd && (!a.ends || Date.parse(a.ends) > windowStart)),
  };
}

/**
 * The weather where each travel day takes her, by item key, for the travel days the forecast reaches that the
 * stays' own weather doesn't cover: going home (from a trip or a run of games), on to a city she chose after a
 * stay, flights to a trip's city, and travel events with a place. Travel days to a stay take that stay's weather
 * in the view.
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
    if (!to || to.kind === "airport" || item.travel?.to) return [];
    return [{ item, to }];
  });
  if (!wanted.length) return {};
  const byCity = new Map<string, Promise<Forecast | undefined>>();
  const homeForecast = home ? getForecast(home.lat, home.lon).catch(() => undefined) : Promise.resolve(undefined);
  const forecastFor = (to: NonNullable<ReturnType<typeof destinationOf>>) => {
    if (to.kind !== "city") return homeForecast;
    if (!byCity.has(to.name))
      byCity.set(to.name, to.at ? getForecast(to.at.lat, to.at.lon).catch(() => undefined) : getCityForecast(to.name));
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
