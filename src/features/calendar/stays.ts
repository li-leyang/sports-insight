/**
 * Turns the games she covers into stays: back-to-back games in one city are one stay, with a travel day
 * before it, a travel day after it, and weather from two days before the first game to the day after the
 * last. Pure functions, unit tested in tests/unit/calendar-stays.test.ts.
 */
import type { Game } from "@/lib/nba/types";
import { dayIn } from "./model";

/** Where a game is played. */
export interface GamePlace {
  /** English city name, e.g. "Los Angeles". */
  city: string;
  lat: number;
  lon: number;
  timeZone: string;
}

export interface Stay {
  /** The first game's id; stable while that game stays in the stay. */
  id: string;
  place: GamePlace;
  games: Game[];
  /** Local `YYYY-MM-DD` game days, in order (one per game). */
  gameDays: string[];
  firstDay: string;
  lastDay: string;
  /** Weather to show, inclusive: two days before the first game to the day after the last. */
  weatherFrom: string;
  weatherTo: string;
}

/**
 * A day on the road between stays. `from` is the stay she leaves, `to` the one she heads to; one of them is
 * missing at the start or end of a run of stays.
 */
export interface TravelDay {
  day: string;
  from?: Stay;
  to?: Stay;
}

/** Arenas closer than this are the same city (the Lakers and the Clippers in Inglewood are 14 km apart). */
const SAME_CITY_KM = 50;
/**
 * Games in the same city stay together when at most this many days apart (Monday and Friday: yes).
 * Further apart, she goes home in between, so they are two stays.
 */
const MAX_DAYS_BETWEEN_GAMES = 4;

export function addDays(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Groups games into stays, in date order. Games without a known place are skipped. */
export function buildStays(games: Game[], placeOf: (game: Game) => GamePlace | undefined): Stay[] {
  const stays: Stay[] = [];
  const sorted = [...new Map(games.map((g) => [g.id, g])).values()].sort((a, b) => a.date.localeCompare(b.date));
  for (const game of sorted) {
    const place = placeOf(game);
    if (!place) continue;
    const day = dayIn(game.date, place.timeZone);
    const last = stays.at(-1);
    if (
      last &&
      distanceKm(last.place, place) < SAME_CITY_KM &&
      daysBetween(last.lastDay, day) <= MAX_DAYS_BETWEEN_GAMES
    ) {
      last.games.push(game);
      last.gameDays.push(day);
      last.lastDay = day;
      last.weatherTo = addDays(day, 1);
    } else {
      stays.push({
        id: game.id,
        place,
        games: [game],
        gameDays: [day],
        firstDay: day,
        lastDay: day,
        weatherFrom: addDays(day, -2),
        weatherTo: addDays(day, 1),
      });
    }
  }
  return stays;
}

/**
 * Travel days: the day before each stay and the day after it. When one stay ends two days before the next
 * begins, the day between is a single trip from one to the other; when the next game is the very next day,
 * she travels that morning.
 */
export function travelDays(stays: Stay[]): TravelDay[] {
  const days: TravelDay[] = [];
  stays.forEach((stay, i) => {
    const prev = stays[i - 1];
    const gap = prev ? daysBetween(prev.lastDay, stay.firstDay) : Infinity;
    if (prev && gap <= 2) {
      days.push({ day: gap === 2 ? addDays(prev.lastDay, 1) : stay.firstDay, from: prev, to: stay });
    } else {
      if (prev) days.push({ day: addDays(prev.lastDay, 1), from: prev });
      days.push({ day: addDays(stay.firstDay, -1), to: stay });
    }
  });
  const last = stays.at(-1);
  if (last) days.push({ day: addDays(last.lastDay, 1), from: last });
  return days;
}
