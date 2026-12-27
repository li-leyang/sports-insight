/**
 * Turns the games she covers into stays: back-to-back games in one city are one stay, with a travel day
 * before it, a travel day after it, and weather from two days before the first game to the day after the
 * last. Games in her home city need no travel and only game-day weather.
 * Pure functions, unit tested in tests/unit/calendar-stays.test.ts.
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
  /** A game in her home city: no travel, weather for game day only. Always a single game. */
  atHome: boolean;
  games: Game[];
  /** Local `YYYY-MM-DD` game days, in order (one per game). */
  gameDays: string[];
  firstDay: string;
  lastDay: string;
  /** Weather to show, inclusive: two days before the first game to the day after the last (game day at home). */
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
export function buildStays(
  games: Game[],
  placeOf: (game: Game) => GamePlace | undefined,
  home?: { lat: number; lon: number },
): Stay[] {
  const stays: Stay[] = [];
  const sorted = [...new Map(games.map((g) => [g.id, g])).values()].sort((a, b) => a.date.localeCompare(b.date));
  for (const game of sorted) {
    const place = placeOf(game);
    if (!place) continue;
    const day = dayIn(game.date, place.timeZone);
    const atHome = home !== undefined && distanceKm(home, place) < SAME_CITY_KM;
    const last = stays.at(-1);
    if (
      !atHome &&
      last &&
      !last.atHome &&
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
        atHome,
        games: [game],
        gameDays: [day],
        firstDay: day,
        lastDay: day,
        weatherFrom: atHome ? day : addDays(day, -2),
        weatherTo: atHome ? day : addDays(day, 1),
      });
    }
  }
  return stays;
}

/**
 * Travel days for the stays away from home: the day before each and the day after it. When one stay ends
 * two days before the next begins, the day between is a single trip from one to the other; when the next
 * game is the very next day, she travels that morning. Home games need no travel, but she can't leave
 * before one: with a home game the day before, she flies on game day.
 */
export function travelDays(stays: Stay[]): TravelDay[] {
  const days: TravelDay[] = [];
  const joined = (a: Stay | undefined, b: Stay | undefined) =>
    a && b && !a.atHome && !b.atHome && daysBetween(a.lastDay, b.firstDay) <= 2;
  stays.forEach((stay, i) => {
    if (stay.atHome) return;
    const prev = stays[i - 1];
    const next = stays[i + 1];
    if (joined(prev, stay)) {
      const gap = daysBetween(prev!.lastDay, stay.firstDay);
      days.push({ day: gap === 2 ? addDays(prev!.lastDay, 1) : stay.firstDay, from: prev, to: stay });
    } else {
      const before = addDays(stay.firstDay, -1);
      days.push({ day: prev?.atHome && prev.lastDay >= before ? stay.firstDay : before, to: stay });
    }
    if (!joined(stay, next)) days.push({ day: addDays(stay.lastDay, 1), from: stay });
  });
  return days;
}

/**
 * Days she is working: every game day, every travel day, and every day on the road between leaving for a
 * trip and getting back (a home game is only its own day).
 */
export function workDays(stays: Stay[], travel: TravelDay[]): Set<string> {
  const days = new Set<string>();
  for (const t of travel) days.add(t.day);
  for (const stay of stays) {
    for (const day of stay.gameDays) days.add(day);
    if (stay.atHome) continue;
    const start = travel.find((t) => t.to?.id === stay.id)?.day ?? stay.firstDay;
    const end = travel.find((t) => t.from?.id === stay.id)?.day ?? stay.lastDay;
    for (let day = start; day <= end; day = addDays(day, 1)) days.add(day);
  }
  return days;
}
