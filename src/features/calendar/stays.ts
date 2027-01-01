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
 * A day on the road between places: `from` is the stay she leaves, `to` the one she heads to. Neither is there
 * at home, or at a city she chose to go on to after a stay (`toCity`, and `fromCity` on the travel that takes her
 * on from it).
 */
export interface TravelDay {
  day: string;
  from?: Stay;
  to?: Stay;
  /** The day worked out from her games, when she moved it to `day`. */
  planned?: string;
  /** Where she goes after `from` instead of home: a city she chose (travel_destinations). */
  toCity?: GamePlace;
  /** Where she sets off from when it is that chosen city: on the travel to the next stay, or back home. */
  fromCity?: GamePlace;
  /** On the travel on from a chosen city: the stay whose travel took her there. */
  stopOf?: string;
  /** With `toCity`: the stay she goes straight on to there, whose own travel in she no longer needs. */
  into?: Stay;
}

/**
 * Which travel day this is: the one that takes her to a stay ("in", also the one between two stays), the one
 * that takes her away from the last stay of a run ("out"), or the one home from the city she went on to after a
 * stay ("back"). Her changes are saved by it.
 */
export interface TravelLeg {
  stayId: string;
  leg: "in" | "out" | "back";
}

/** Her change to a travel day: travel on another day instead, or (null) no travel day at all. */
export interface TravelMove extends TravelLeg {
  day: string | null;
}

/** Her change to where a stay's travel out takes her: another city instead of home. */
export interface TravelDestination {
  stayId: string;
  place: GamePlace;
}

export function legOf(travel: TravelDay): TravelLeg {
  if (travel.to) return { stayId: travel.to.id, leg: "in" };
  if (travel.from) return { stayId: travel.from.id, leg: "out" };
  return { stayId: travel.stopOf!, leg: "back" };
}

export const legKey = (leg: TravelLeg) => `${leg.stayId}:${leg.leg}`;

/** Where a travel day sets off from, or takes her: a stay's or a chosen city's place, or (undefined) home. */
export const departsFrom = (travel: TravelDay): GamePlace | undefined => travel.from?.place ?? travel.fromCity;
export const arrivesAt = (travel: TravelDay): GamePlace | undefined => travel.to?.place ?? travel.toCity;

/** Arenas closer than this are the same city (the Lakers and the Clippers in Inglewood are 14 km apart). */
export const SAME_CITY_KM = 50;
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
  /** Her booked trips: games in one city on one trip are one stay however far apart, she doesn't go home between. */
  trips: readonly { startsOn: string; endsOn: string }[] = [],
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
      (daysBetween(last.lastDay, day) <= MAX_DAYS_BETWEEN_GAMES ||
        trips.some((t) => t.startsOn <= last.lastDay && day <= t.endsOn))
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
 * A city she goes on to after a stay leads on to her next stay when its first game is at most this many days
 * after she gets there; later than that, she goes home in between.
 */
const STOP_DAYS = 7;

/**
 * Travel days for the stays away from home: the day before each and the day after it. When one stay ends
 * two days before the next begins, the day between is a single trip from one to the other; when the next
 * game is the very next day, she travels that morning. Home games need no travel, but she can't leave
 * before one: with a home game the day before, she flies on game day.
 *
 * Her changes win: a moved travel day keeps the planned one to go back to, a dropped one is gone, and a stay's
 * travel out can take her to another city instead of home. From there she travels on to her next stay (or is
 * already there, when it is in that city), or, with no stay soon after, back home the next day.
 */
export function travelDays(
  stays: Stay[],
  moves: readonly TravelMove[] = [],
  destinations: readonly TravelDestination[] = [],
): TravelDay[] {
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
  const byLeg = new Map(moves.map((m) => [legKey(m), m]));
  const moved = (travel: TravelDay): TravelDay[] => {
    const move = byLeg.get(legKey(legOf(travel)));
    if (!move) return [travel];
    if (move.day === null) return [];
    return move.day === travel.day ? [travel] : [{ ...travel, day: move.day, planned: travel.day }];
  };
  const planned = days.flatMap(moved);
  if (!destinations.length) return planned;

  const chosen = new Map(destinations.map((d) => [d.stayId, d.place]));
  const out: TravelDay[] = [];
  /** Travel in to a stay that now sets off from a chosen city (or isn't needed at all), by stay id. */
  const onward = new Map<string, { place: GamePlace; stopOf: string } | "none">();
  for (const travel of planned) {
    const into = travel.to && !travel.from ? onward.get(travel.to.id) : undefined;
    if (into === "none") continue;
    if (into) {
      out.push({ ...travel, fromCity: into.place, stopOf: into.stopOf });
      continue;
    }
    const place = !travel.to && travel.from ? chosen.get(travel.from.id) : undefined;
    if (!place) {
      out.push(travel);
      continue;
    }
    const stay = travel.from!;
    const next = stays[stays.indexOf(stay) + 1];
    const soon = next && !next.atHome && daysBetween(travel.day, next.firstDay) <= STOP_DAYS;
    if (soon && distanceKm(next.place, place) < SAME_CITY_KM) {
      // Already there for the next stay.
      out.push({ ...travel, toCity: place, into: next });
      onward.set(next.id, "none");
    } else if (soon) {
      out.push({ ...travel, toCity: place });
      onward.set(next.id, { place, stopOf: stay.id });
    } else {
      out.push({ ...travel, toCity: place });
      out.push(...moved({ day: addDays(travel.day, 1), fromCity: place, stopOf: stay.id }));
    }
  }
  return out;
}

/**
 * The cities she chose to go on to after a stay, and when she is there: she gets there on `from` and wakes up
 * there every day after it, to `to`, the day she travels on (or, going straight on to a stay there, that stay's
 * first day).
 */
export interface Stop {
  stayId: string;
  place: GamePlace;
  from: string;
  to: string;
}

export function stopsOf(travel: readonly TravelDay[]): Stop[] {
  return travel.flatMap((t) => {
    if (!t.toCity || !t.from) return [];
    const on = travel.find((u) => u.stopOf === t.from!.id);
    const to = t.into?.firstDay ?? on?.day ?? t.day;
    return [{ stayId: t.from.id, place: t.toCity, from: t.day, to: to < t.day ? t.day : to }];
  });
}

/**
 * Her runs away from home, each as the travel days that make it, in order: from leaving home to getting back
 * (or the last travel day there is). A travel day from home starts one; a travel day home ends one.
 */
export function routesOf(travel: readonly TravelDay[]): TravelDay[][] {
  const sorted = [...travel].sort((a, b) => a.day.localeCompare(b.day));
  const routes: TravelDay[][] = [];
  let current: TravelDay[] | undefined;
  for (const t of sorted) {
    if (!current || !departsFrom(t)) routes.push((current = []));
    current.push(t);
    if (!arrivesAt(t)) current = undefined;
  }
  return routes;
}

/**
 * Days she is on the road for her games: every day from leaving for a run of stays to getting back home.
 * Home games are not on the road.
 */
export function roadDays(stays: Stay[], travel: TravelDay[]): Set<string> {
  const days = new Set<string>();
  for (const stay of stays) {
    if (stay.atHome) continue;
    // A travel day she moved past a game day still leaves the stay's own days on the road.
    const start = [travel.find((t) => t.to?.id === stay.id)?.day ?? stay.firstDay, stay.firstDay].sort()[0];
    const end = [travel.find((t) => t.from?.id === stay.id)?.day ?? stay.lastDay, stay.lastDay].sort()[1];
    for (let day = start; day <= end; day = addDays(day, 1)) days.add(day);
  }
  // The cities she went on to, from getting there to leaving.
  for (const stop of stopsOf(travel)) for (let day = stop.from; day <= stop.to; day = addDays(day, 1)) days.add(day);
  return days;
}
