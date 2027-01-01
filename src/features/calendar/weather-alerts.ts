import "server-only";

import type { Trip } from "@/features/trips/types";
import { placeAlerts, type AlertPlace, type WeatherAlert } from "@/features/weather/alerts";
import { getOfficialAlerts } from "@/lib/nws/client";
import { getForecast } from "@/lib/open-meteo/client";
import { tripSpan } from "./day-tile";
import { eachDay } from "./model";
import { placeOfCity } from "./plan";
import { addDays, type GamePlace, type Stay, type Stop } from "./stays";

/** How far ahead alerts look: the days a forecast is good enough to plan travel around. */
export const ALERT_DAYS = 10;

/**
 * Weather alerts for the days ahead where she will be: the cities of the games she covers (from the day she
 * travels there to the day she travels on), the cities she goes on to after them (from getting there to
 * leaving), and her trips' cities (every day of the trip). Official NWS alerts
 * (US only) and the ones read from the forecast. Places whose weather can't be had are left out.
 */
export async function getWeatherAlerts(input: {
  stays: Stay[];
  stops: Stop[];
  trips: Trip[];
  today: string;
}): Promise<WeatherAlert[]> {
  const { today } = input;
  const last = addDays(today, ALERT_DAYS - 1);
  const ahead = (from: string, to: string) =>
    from > last || to < today ? [] : eachDay(from < today ? today : from, to > last ? last : to);

  const wanted: { place: GamePlace; days: string[] }[] = [
    ...input.stays.map((s) => ({
      place: s.place,
      days: s.atHome ? ahead(s.firstDay, s.lastDay) : ahead(addDays(s.firstDay, -1), addDays(s.lastDay, 1)),
    })),
    ...input.stops.map((s) => ({ place: s.place, days: ahead(s.from, s.to) })),
    ...(await Promise.all(
      input.trips.map(async (trip) => {
        const span = tripSpan(trip);
        const days = ahead(span.startsOn, span.endsOn);
        const place = days.length ? await placeOfCity(trip.city) : undefined;
        return place ? [{ place, days }] : [];
      }),
    ).then((found) => found.flat())),
  ].filter((w) => w.days.length);

  const places = await Promise.all(
    wanted.map(async ({ place, days }): Promise<AlertPlace | undefined> => {
      const [forecast, official] = await Promise.all([
        getForecast(place.lat, place.lon).catch(() => undefined),
        getOfficialAlerts(place.lat, place.lon),
      ]);
      if (!forecast && !official.length) return undefined;
      return { ...place, days, forecast: forecast?.days ?? [], official };
    }),
  );
  return placeAlerts(places.filter((p) => p !== undefined));
}
