/**
 * Calendar model: merges the games she covers, her travel days, league key dates and her own events into days.
 * Pure functions, unit tested in tests/unit/calendar-model.test.ts.
 */
import type { EventType } from "@/lib/supabase/database.types";
import type { Flight, Trip } from "@/features/trips/types";
import type { Game, SeasonDate } from "@/lib/nba/types";
import type { Holiday } from "./holidays";
import type { KeyDate } from "./key-dates";
import type { TravelDay } from "./stays";
import { dateTimeFormat } from "@/lib/intl";

/** "game": one she covers; "teamGame": on the schedule of a team she follows on the calendar. */
export type CalendarKind = "game" | "teamGame" | EventType | "season" | "holiday";

export interface UserEvent {
  id: string;
  title: string;
  type: EventType;
  /** `YYYY-MM-DD`. */
  startsOn: string;
  /** `HH:mm`, or undefined for all-day. */
  startTime?: string;
  /** `HH:mm`; undefined means the type's usual length (see conflicts.ts). */
  endTime?: string;
  /** Inclusive last day for multi-day events. */
  endsOn?: string;
  location?: string;
  notes?: string;
}

/**
 * A flight from one of her trips. `leg` says where it takes her: "out" to the trip's city, "onward" to another
 * airport on the way, "home" back home (the last flight of a trip with more than one).
 */
interface TripFlight {
  flight: Flight;
  trip: Pick<Trip, "id" | "name" | "city">;
  leg: "out" | "onward" | "home";
}

export interface CalendarItem {
  key: string;
  kind: CalendarKind;
  /** `YYYY-MM-DD` in the local time of where it happens. */
  day: string;
  /** Sort key within the day, `HH:mm`; all-day items use "00:00". */
  time: string;
  game?: Game;
  event?: UserEvent;
  /** A travel day worked out from her games (not one she typed). */
  travel?: TravelDay;
  /** A flight from her trips; also a travel day. */
  flight?: TripFlight;
  /** A curated league key date. */
  keyDate?: KeyDate;
  /** A season phase from ESPN, for seasons without curated key dates. */
  season?: SeasonDate;
  /** A US or Chinese holiday. */
  holiday?: Holiday;
}

/** Calendar day of an instant in a time zone. */
export function dayIn(iso: string, timeZone: string): string {
  return dateTimeFormat("en-CA", { timeZone }).format(new Date(iso));
}

/** Every day (`YYYY-MM-DD`, in order) it is somewhere on Earth at an instant, from UTC-12 to UTC+14: two or three. */
export function daysAnywhere(now: Date): string[] {
  // IANA's Etc zones have the sign flipped: Etc/GMT-14 is UTC+14.
  const zones = Array.from({ length: 27 }, (_, i) => i - 12).map((h) =>
    h === 0 ? "UTC" : `Etc/GMT${h > 0 ? "-" : "+"}${Math.abs(h)}`,
  );
  return [...new Set(zones.map((zone) => dayIn(now.toISOString(), zone)))].sort();
}

/** Minutes a time zone is ahead of UTC at an instant (-420 for Pacific daylight time). */
function offsetMinutes(at: number, timeZone: string): number {
  const parts = dateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(at));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return (Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute")) - at) / 60_000;
}

/**
 * Epoch ms of a wall-clock time on a day in a time zone, e.g. 19:30 on 2027-01-05 in Los Angeles. A time the
 * clocks skip when they go forward (02:30) is the moment they jump to.
 */
export function zonedInstant(day: string, time: string, timeZone: string): number {
  const wall = Date.parse(`${day}T${time}:00Z`);
  const first = wall - offsetMinutes(wall, timeZone) * 60_000;
  const second = wall - offsetMinutes(first, timeZone) * 60_000;
  const reads = (at: number) => at + offsetMinutes(at, timeZone) * 60_000 === wall;
  if (reads(second)) return second;
  if (reads(first)) return first;
  return Math.max(first, second);
}

function timeIn(iso: string, timeZone: string): string {
  return dateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
    new Date(iso),
  );
}

/** Every `YYYY-MM-DD` from start to end inclusive. */
export function eachDay(start: string, end: string): string[] {
  const days: string[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (d <= last && days.length < 400) {
    days.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return days;
}

export function buildCalendar(input: {
  games: Game[];
  /** Games of the teams she follows on the calendar; those she covers show as hers instead. */
  teamGames?: Game[];
  /** Resolves the arena time zone for a game. */
  gameTimeZone: (game: Game) => string;
  events: UserEvent[];
  travel?: TravelDay[];
  /** Her trips; each flight is a travel day on the day it leaves. */
  trips?: Trip[];
  keyDates?: KeyDate[];
  holidays?: Holiday[];
  seasonDates: SeasonDate[];
}): CalendarItem[] {
  const items: CalendarItem[] = [];
  const seen = new Set<string>();
  for (const game of input.games) {
    if (seen.has(game.id)) continue; // the same game appears in both teams' schedules
    seen.add(game.id);
    const tz = input.gameTimeZone(game);
    items.push({ key: `game-${game.id}`, kind: "game", day: dayIn(game.date, tz), time: timeIn(game.date, tz), game });
  }
  for (const game of input.teamGames ?? []) {
    if (seen.has(game.id)) continue;
    seen.add(game.id);
    const tz = input.gameTimeZone(game);
    items.push({
      key: `team-game-${game.id}`,
      kind: "teamGame",
      day: dayIn(game.date, tz),
      time: timeIn(game.date, tz),
      game,
    });
  }
  for (const event of input.events) {
    for (const day of eachDay(event.startsOn, event.endsOn ?? event.startsOn)) {
      items.push({ key: `event-${event.id}-${day}`, kind: event.type, day, time: event.startTime ?? "00:00", event });
    }
  }
  for (const travel of input.travel ?? []) {
    items.push({
      key: `travel-${travel.day}-${travel.from?.id ?? ""}-${travel.to?.id ?? ""}-${travel.stopOf ?? ""}`,
      kind: "travel",
      day: travel.day,
      time: "00:00",
      travel,
    });
  }
  for (const trip of input.trips ?? []) {
    const flights = [...trip.flights].sort((a, b) => a.departsAt.localeCompare(b.departsAt));
    flights.forEach((flight, i) => {
      const leg = i === 0 ? "out" : i === flights.length - 1 ? "home" : "onward";
      items.push({
        key: `flight-${flight.id}`,
        kind: "travel",
        day: flight.departsAt.slice(0, 10),
        time: flight.departsAt.slice(11, 16),
        flight: { flight, trip: { id: trip.id, name: trip.name, city: trip.city }, leg },
      });
    });
  }
  for (const keyDate of input.keyDates ?? []) {
    for (const day of eachDay(keyDate.start, keyDate.end ?? keyDate.start)) {
      items.push({ key: `key-${keyDate.id}-${day}`, kind: "season", day, time: "00:00", keyDate });
    }
  }
  for (const holiday of input.holidays ?? []) {
    items.push({ key: holiday.id, kind: "holiday", day: holiday.day, time: "00:00", holiday });
  }
  for (const season of input.seasonDates) {
    items.push({ key: `season-${season.milestone}`, kind: "season", day: season.day, time: "00:00", season });
  }
  return items.sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time));
}

export function groupByDay(items: CalendarItem[]): Map<string, CalendarItem[]> {
  const map = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const list = map.get(item.day);
    if (list) list.push(item);
    else map.set(item.day, [item]);
  }
  return map;
}

/** Weeks (Sunday first) covering a month, as `YYYY-MM-DD` cells; null pads days outside the month. */
export function monthGrid(month: string): (string | null)[][] {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: first.getUTCDay() }, () => null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(`${month}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** "2027-01" plus/minus months. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/** NBA season end year for a date: October 2026 to September 2027 is the 2027 season. */
export function seasonEndYear(day: string): number {
  const [y, m] = day.split("-").map(Number);
  return m >= 8 ? y + 1 : y;
}

/** First and last `YYYY-MM-DD` of a month like "2027-02". */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}
