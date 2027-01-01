/**
 * What a day block in the month grid shows: its games as split tiles (away logo top-left, home logo
 * bottom-right, the live or final score between them), its travel (a plane, where to, the weather there),
 * and which days take the trip color (the days she travels or works a game) or are inside a trip.
 * Pure functions, unit tested in tests/unit/calendar-day-tile.test.ts.
 */
import { liveParts } from "@/features/games/status";
import type { ScoreRow } from "@/features/today/scoreboard";
import type { Trip } from "@/features/trips/types";
import type { Locale } from "@/i18n/config";
import type { Game, GameState } from "@/lib/nba/types";
import { eachDay, type CalendarItem } from "./model";
import { arrivesAt, roadDays, type Stay, type TravelDay } from "./stays";

/**
 * Where a travel day takes her: a city (with where it is, when known), home, or an airport when that is all a
 * flight says.
 */
export type Destination =
  | { kind: "city"; name: string; at?: { lat: number; lon: number } }
  | { kind: "home" }
  | { kind: "airport"; code: string };

/**
 * How a day block is laid out: one game fills it, two or more share it, a travel day shows a big plane, a
 * game on a travel day keeps the game in the block and the travel in its top line, and anything else lists.
 */
type TileLayout = "game" | "games" | "travel" | "gameTravel" | "plain";

export interface DayTile {
  layout: TileLayout;
  /** Her own games first, then the games of the teams she follows, each in tip-off order. */
  games: CalendarItem[];
  /** The day's travel, shown once even when a flight and a planned travel day fall on the same day. */
  travel?: CalendarItem;
  /** Everything else: events, holidays, key dates, and further travel items. */
  others: CalendarItem[];
}

/** The travel item that speaks for a day: a flight she booked, else a travel day from her games, else an event. */
const travelRank = (i: CalendarItem) => (i.flight ? 0 : i.travel ? 1 : 2);

function isTravel(item: CalendarItem): boolean {
  return item.kind === "travel";
}

export function dayTile(items: CalendarItem[]): DayTile {
  const games = items
    .filter((i) => i.kind === "game" || i.kind === "teamGame")
    .sort((a, b) => Number(a.kind !== "game") - Number(b.kind !== "game") || a.time.localeCompare(b.time));
  const travel = items.filter(isTravel).sort((a, b) => travelRank(a) - travelRank(b))[0];
  const others = items.filter((i) => !games.includes(i) && i !== travel);
  const layout: TileLayout = games.length
    ? travel
      ? "gameTravel"
      : games.length === 1
        ? "game"
        : "games"
    : travel
      ? "travel"
      : "plain";
  return { layout, games, travel, others };
}

/** Where a travel item takes her. */
export function destinationOf(item: CalendarItem): Destination | undefined {
  if (item.flight) {
    const { flight, trip, leg } = item.flight;
    if (leg === "home") return { kind: "home" };
    if (leg === "out" && trip.city) return { kind: "city", name: trip.city };
    if (flight.toAirport) return { kind: "airport", code: flight.toAirport };
    return trip.city ? { kind: "city", name: trip.city } : undefined;
  }
  if (item.travel) {
    const to = arrivesAt(item.travel);
    return to ? { kind: "city", name: to.city, at: { lat: to.lat, lon: to.lon } } : { kind: "home" };
  }
  if (item.event?.type === "travel") return { kind: "city", name: item.event.location ?? item.event.title };
  return undefined;
}

/** A trip's days on the calendar, from the day she leaves to the day she is back, both inclusive. */
export interface TripSpan {
  startsOn: string;
  endsOn: string;
}

/**
 * When a trip starts and ends. With flights, it ends on the day of the last one: the flight home, or, for a trip
 * booked one way so far, the flight out, so a trip without a way back doesn't run on over the days after it.
 * Without flights, the trip's own dates are all there is.
 */
export function tripSpan(trip: Pick<Trip, "startsOn" | "endsOn" | "flights">): TripSpan {
  const flightDays = trip.flights.map((f) => f.departsAt.slice(0, 10)).sort();
  if (!flightDays.length) return { startsOn: trip.startsOn, endsOn: trip.endsOn };
  const first = flightDays[0];
  return { startsOn: first < trip.startsOn ? first : trip.startsOn, endsOn: flightDays.at(-1)! };
}

export interface DayMarks {
  /** Days that take the trip color: every day she is away, and the days of her games at home. */
  working: Set<string>;
  /** Every day she is away, from the day she leaves to the day she is back, travel days included. */
  away: Set<string>;
}

/**
 * Which days she is away and which take the trip color, from her stays and their travel days, her trips, and
 * the day's items (her games, flights and travel events). Trips that overlap, booked ones or planned from her
 * games, make one span: each day counts once, from the first departure to the last day back.
 */
export function dayMarks(input: {
  stays: Stay[];
  travel: TravelDay[];
  trips: TripSpan[];
  items: CalendarItem[];
}): DayMarks {
  const away = roadDays(input.stays, input.travel);
  for (const t of input.travel) away.add(t.day);
  for (const item of input.items) if (isTravel(item)) away.add(item.day);
  for (const trip of input.trips) for (const day of eachDay(trip.startsOn, trip.endsOn)) away.add(day);
  const working = new Set(away);
  // A home game is a work day, not a trip.
  for (const item of input.items) if (item.kind === "game") working.add(item.day);
  return { working, away };
}

interface SideView {
  score?: number;
  /** Set once the game is over. */
  winner?: boolean;
}

/** A game as its tile shows it, with the latest scoreboard check laid over the (slower) schedule. */
export interface GameView {
  state: GameState;
  away: SideView;
  home: SideView;
  /** While on: the quarter ("Q3", "第3节") or, between quarters, the whole status ("Halftime"). */
  period?: string;
  /** While the clock runs: the time left in the quarter. */
  clock?: string;
}

/** A game as its tile shows it: nothing but the teams before tip-off, the score once it's on. */
export function gameView(game: Game, row: ScoreRow | undefined, locale: Locale): GameView {
  const state = row?.state ?? game.state;
  const side = (role: "away" | "home"): SideView => {
    if (state === "pre") return {};
    const fromRow = row?.sides.find((s) => s.role === role);
    const score = fromRow ? fromRow.score : game[role].score;
    if (state !== "post") return { score };
    const other = role === "away" ? "home" : "away";
    const otherScore = row ? row.sides.find((s) => s.role === other)?.score : game[other].score;
    const winner =
      (fromRow ? fromRow.winner : game[role].winner) ??
      (score !== undefined && otherScore !== undefined ? score > otherScore : undefined);
    return { score, winner };
  };
  const view: GameView = { state, away: side("away"), home: side("home") };
  if (state === "in") {
    if (row) {
      view.period = row.status;
      view.clock = row.clock;
    } else {
      const parts = liveParts(game, locale);
      view.period = parts.period;
      view.clock = parts.clock;
    }
  }
  return view;
}
