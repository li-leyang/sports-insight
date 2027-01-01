/**
 * How long a drive between two of her games' cities takes, for the back-to-back rule: games on consecutive
 * days in two cities are normally not planned, unless they are in one city or a drive of three hours or less
 * apart (she drives over the morning after). Deterministic, no live routing API, so the calendar and the server
 * always agree. Pure, unit tested in tests/unit/calendar-drive.test.ts.
 */
import { metroOf } from "./metros";
import { distanceKm, SAME_CITY_KM, type GamePlace } from "./stays";

/** The longest drive to the next day's game that still needs no flight. */
export const MAX_BACK_TO_BACK_DRIVE_MINUTES = 180;

/**
 * Arena to arena drive times, in minutes, for the NBA cities (and Seattle) within about four hours of each
 * other. They are typical times without rush-hour traffic, rounded to 5 minutes, as Google Maps and Apple Maps
 * gave them for the arena addresses in 2026; a bad traffic day adds to them. Pairs over three hours are listed
 * too, so the clash says how long the drive is instead of guessing.
 *
 * Keyed by the cities' English names in metros.ts, in either order.
 */
const DRIVES: [string, string, number][] = [
  // Madison Square Garden to the Wells Fargo Center, 95 mi by the New Jersey Turnpike (Barclays Center is New York).
  ["New York", "Philadelphia", 110],
  // Wells Fargo Center to Capital One Arena, 140 mi by I-95.
  ["Philadelphia", "Washington", 150],
  // Capital One Arena to Madison Square Garden, 225 mi.
  ["New York", "Washington", 240],
  // TD Garden to Madison Square Garden, 215 mi by I-95 or I-84: over three hours.
  ["Boston", "New York", 225],
  // Fiserv Forum to the United Center, 92 mi by I-94.
  ["Chicago", "Milwaukee", 95],
  // Gainbridge Fieldhouse to the United Center, 183 mi by I-65 (the hour gained going west doesn't count).
  ["Chicago", "Indianapolis", 180],
  // Rocket Arena to Little Caesars Arena, 170 mi by I-80 and I-75.
  ["Cleveland", "Detroit", 165],
  // Little Caesars Arena to Scotiabank Arena, 230 mi, with the border crossing.
  ["Detroit", "Toronto", 240],
  // Chase Center to the Golden 1 Center, 88 mi by I-80.
  ["Sacramento", "San Francisco", 95],
  // Moda Center to Climate Pledge Arena, 174 mi by I-5.
  ["Portland", "Seattle", 175],
  // Toyota Center to the Frost Bank Center, 197 mi by I-10: right at three hours.
  ["Houston", "San Antonio", 180],
  // American Airlines Center to the Toyota Center, 240 mi by I-45.
  ["Dallas", "Houston", 225],
  // American Airlines Center to the Paycom Center, 205 mi by I-35.
  ["Dallas", "Oklahoma City", 190],
  // Kaseya Center to the Kia Center, 235 mi by Florida's Turnpike.
  ["Miami", "Orlando", 210],
  // Spectrum Center to State Farm Arena, 245 mi by I-85.
  ["Atlanta", "Charlotte", 220],
  // Crypto.com Arena to T-Mobile Arena, 270 mi by I-15.
  ["Las Vegas", "Los Angeles", 240],
];

const pairKey = (a: string, b: string) => [a, b].sort().join("|");
const byPair = new Map(DRIVES.map(([a, b, minutes]) => [pairKey(a, b), minutes]));

/**
 * For places not listed: roads run about 1.4 times the straight line, at about 80 km/h with the way out of one
 * city and into the other. Both err long, so a pair not listed is never let through as a short drive when it
 * isn't one: three hours by the estimate is about 170 km in a straight line, while the listed pairs of three
 * hours or less are 120 to 300 km apart.
 */
const ROAD_FACTOR = 1.4;
const KM_PER_HOUR = 80;

export interface Drive {
  minutes: number;
  /** Worked out from the distance, not listed: an upper bound more than a real drive time. */
  estimated: boolean;
  /** Straight-line distance between the two places. */
  km: number;
}

/** The drive between two places: 0 minutes within one city, listed for the NBA's nearby cities, else estimated. */
export function driveBetween(a: GamePlace, b: GamePlace): Drive {
  const km = distanceKm(a, b);
  const [ma, mb] = [metroOf(a), metroOf(b)];
  if (km < SAME_CITY_KM || (ma && mb && ma.city === mb.city)) return { minutes: 0, estimated: false, km };
  const listed = ma && mb ? byPair.get(pairKey(ma.city, mb.city)) : undefined;
  if (listed !== undefined) return { minutes: listed, estimated: false, km };
  return { minutes: Math.ceil(((km * ROAD_FACTOR) / KM_PER_HOUR) * 60), estimated: true, km };
}

/** Whether she can drive from one game's city to the next day's game: one city, or three hours or less apart. */
export function shortDrive(drive: Drive): boolean {
  return drive.minutes <= MAX_BACK_TO_BACK_DRIVE_MINUTES;
}
