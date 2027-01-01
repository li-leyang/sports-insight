/**
 * Cities as one place to be: two arenas, a trip's city or an event's place are in the same city when they are
 * close enough to work both without travel (the Lakers and the Clippers, the Knicks and the Nets). Trip cities
 * are typed by hand, so the NBA's cities are listed with the names people use for them, in English and Chinese.
 * Pure, unit tested in tests/unit/calendar-conflicts.test.ts.
 */
import { cityFromChinese } from "@/i18n/names";
import { airportCity } from "@/lib/airports";
import { distanceKm, SAME_CITY_KM, type GamePlace } from "./stays";

/** A place with coordinates is in the same city as another within SAME_CITY_KM. */
export function sameCity(a: { lat: number; lon: number }, b: { lat: number; lon: number }): boolean {
  return distanceKm(a, b) < SAME_CITY_KM;
}

/** The NBA's cities and the other places it plays, each with the other names it goes by. */
const CITIES: (GamePlace & { aliases?: string[] })[] = [
  { city: "Atlanta", lat: 33.757, lon: -84.396, timeZone: "America/New_York" },
  { city: "Boston", lat: 42.366, lon: -71.062, timeZone: "America/New_York" },
  {
    city: "New York",
    lat: 40.751,
    lon: -73.993,
    timeZone: "America/New_York",
    aliases: ["NYC", "New York City", "Manhattan", "Brooklyn", "Newark"],
  },
  { city: "Charlotte", lat: 35.225, lon: -80.839, timeZone: "America/New_York" },
  { city: "Chicago", lat: 41.881, lon: -87.674, timeZone: "America/Chicago" },
  { city: "Cleveland", lat: 41.496, lon: -81.688, timeZone: "America/New_York" },
  { city: "Dallas", lat: 32.79, lon: -96.81, timeZone: "America/Chicago", aliases: ["Fort Worth"] },
  { city: "Denver", lat: 39.749, lon: -105.008, timeZone: "America/Denver" },
  { city: "Detroit", lat: 42.341, lon: -83.055, timeZone: "America/Detroit" },
  {
    city: "San Francisco",
    lat: 37.768,
    lon: -122.388,
    timeZone: "America/Los_Angeles",
    aliases: ["SF", "Bay Area", "San Francisco Bay Area", "Oakland"],
  },
  { city: "Houston", lat: 29.751, lon: -95.362, timeZone: "America/Chicago" },
  { city: "Indianapolis", lat: 39.764, lon: -86.155, timeZone: "America/Indiana/Indianapolis" },
  {
    city: "Los Angeles",
    lat: 34.043,
    lon: -118.267,
    timeZone: "America/Los_Angeles",
    aliases: ["LA", "L.A.", "Inglewood"],
  },
  { city: "Memphis", lat: 35.138, lon: -90.051, timeZone: "America/Chicago" },
  { city: "Miami", lat: 25.781, lon: -80.188, timeZone: "America/New_York" },
  { city: "Milwaukee", lat: 43.045, lon: -87.917, timeZone: "America/Chicago" },
  {
    city: "Minneapolis",
    lat: 44.979,
    lon: -93.276,
    timeZone: "America/Chicago",
    aliases: ["St. Paul", "Saint Paul", "Minneapolis-St. Paul"],
  },
  { city: "New Orleans", lat: 29.949, lon: -90.082, timeZone: "America/Chicago" },
  { city: "Oklahoma City", lat: 35.463, lon: -97.515, timeZone: "America/Chicago", aliases: ["OKC"] },
  { city: "Orlando", lat: 28.539, lon: -81.384, timeZone: "America/New_York" },
  { city: "Philadelphia", lat: 39.901, lon: -75.172, timeZone: "America/New_York", aliases: ["Philly"] },
  { city: "Phoenix", lat: 33.446, lon: -112.071, timeZone: "America/Phoenix" },
  { city: "Portland", lat: 45.532, lon: -122.667, timeZone: "America/Los_Angeles" },
  { city: "Sacramento", lat: 38.58, lon: -121.5, timeZone: "America/Los_Angeles" },
  { city: "San Antonio", lat: 29.427, lon: -98.437, timeZone: "America/Chicago" },
  { city: "Toronto", lat: 43.643, lon: -79.379, timeZone: "America/Toronto" },
  { city: "Salt Lake City", lat: 40.768, lon: -111.901, timeZone: "America/Denver", aliases: ["SLC"] },
  { city: "Washington", lat: 38.898, lon: -77.021, timeZone: "America/New_York", aliases: ["Washington, D.C.", "DC"] },
  // Not NBA cities, but where it plays, holds its events or she may well fly through.
  { city: "Las Vegas", lat: 36.169, lon: -115.14, timeZone: "America/Los_Angeles", aliases: ["Vegas"] },
  { city: "Seattle", lat: 47.622, lon: -122.354, timeZone: "America/Los_Angeles" },
  { city: "Mexico City", lat: 19.404, lon: -99.097, timeZone: "America/Mexico_City" },
  { city: "Paris", lat: 48.839, lon: 2.379, timeZone: "Europe/Paris" },
  { city: "London", lat: 51.503, lon: 0.003, timeZone: "Europe/London" },
  { city: "Berlin", lat: 52.508, lon: 13.443, timeZone: "Europe/Berlin" },
  { city: "Manchester", lat: 53.488, lon: -2.244, timeZone: "Europe/London" },
  { city: "Abu Dhabi", lat: 24.467, lon: 54.6, timeZone: "Asia/Dubai" },
  { city: "Beijing", lat: 39.904, lon: 116.407, timeZone: "Asia/Shanghai" },
  { city: "Shanghai", lat: 31.23, lon: 121.474, timeZone: "Asia/Shanghai" },
];

/** The listed city a place is in (within SAME_CITY_KM of it), nearest first. */
export function metroOf(place: { lat: number; lon: number }): GamePlace | undefined {
  let best: (typeof CITIES)[number] | undefined;
  let bestKm = SAME_CITY_KM;
  for (const city of CITIES) {
    const km = distanceKm(place, city);
    if (km < bestKm) [best, bestKm] = [city, km];
  }
  return best && { city: best.city, lat: best.lat, lon: best.lon, timeZone: best.timeZone };
}

/** The listed cities' English names, for suggesting where she goes. */
export const CITY_NAMES: readonly string[] = CITIES.map((c) => c.city);

const normalize = (name: string) => name.trim().toLowerCase().replace(/[.,]/g, "").replace(/\s+/g, " ");

const byName = new Map<string, GamePlace>();
for (const { aliases = [], ...place } of CITIES)
  for (const name of [place.city, ...aliases]) byName.set(normalize(name), place);

/**
 * A city typed by hand ("Brooklyn", "LA", "纽约", "Boston, MA", "JFK"), when it is one of the listed ones.
 * Anything else is resolved on the server by geocoding (see api.ts), or stays unknown.
 */
export function knownCity(name: string | undefined): GamePlace | undefined {
  if (!name?.trim()) return undefined;
  const raw = name.trim();
  const english = cityFromChinese(raw) ?? airportCity(/^[A-Za-z]{3}$/.test(raw) ? raw : undefined) ?? raw;
  const full = byName.get(normalize(english));
  if (full) return full;
  // "Boston, MA" or "Boston MA": the part before the state.
  const head = english.split(/,|\s+(?=[A-Z]{2}$)/)[0];
  return head && head !== english ? byName.get(normalize(head)) : undefined;
}
