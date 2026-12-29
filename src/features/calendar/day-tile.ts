/**
 * What a day block in the month grid shows: its games as split tiles (away logo top-left, home logo
 * bottom-right) with the time, live score or final score, its travel (a plane, where to, the weather there),
 * and whether it is a trip day, which takes the shared bright trip color.
 * Pure functions, unit tested in tests/unit/calendar-day-tile.test.ts.
 */
import { liveParts } from "@/features/games/status";
import type { ScoreRow } from "@/features/today/scoreboard";
import type { Trip } from "@/features/trips/types";
import type { Locale } from "@/i18n/config";
import { intlLocale } from "@/i18n/config";
import type { Game, GameState } from "@/lib/nba/types";
import { dayIn, eachDay, type CalendarItem } from "./model";
import { daysBetween } from "./stays";

/** Where a travel day takes her: a city, home, or an airport when that is all a flight says. */
export type Destination = { kind: "city"; name: string } | { kind: "home" } | { kind: "airport"; code: string };

/**
 * How a day block is laid out: one game fills it, two or more share it, a travel day shows a big plane, a
 * game on a travel day keeps the game in the block and the travel in its top line, and anything else lists.
 */
export type TileLayout = "game" | "games" | "travel" | "gameTravel" | "plain";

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

export function isTravel(item: CalendarItem): boolean {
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
  if (item.travel) return item.travel.to ? { kind: "city", name: item.travel.to.place.city } : { kind: "home" };
  if (item.event?.type === "travel") return { kind: "city", name: item.event.location ?? item.event.title };
  return undefined;
}

/** Every day of her trips, from the day she leaves to the day she is back. */
export function tripDays(trips: Pick<Trip, "startsOn" | "endsOn">[]): Set<string> {
  return new Set(trips.flatMap((t) => eachDay(t.startsOn, t.endsOn)));
}

export interface SideView {
  score?: number;
  /** Set once the game is over. */
  winner?: boolean;
}

/** A game as its tile shows it, with the latest scoreboard check laid over the (slower) schedule. */
export interface GameView {
  state: GameState;
  away: SideView;
  home: SideView;
  /** Before tip-off: the time in the reader's time zone, e.g. "7:30 PM" or "19:30". */
  time?: string;
  /** Before tip-off: days from the block's day to the reader's day of tip-off (1 for a morning game in Beijing). */
  dayShift?: number;
  /** While on: the quarter ("Q3", "第3节") or, between quarters, the whole status ("Halftime"). */
  period?: string;
  /** While the clock runs: the time left in the quarter. */
  clock?: string;
}

export function gameView(
  game: Game,
  row: ScoreRow | undefined,
  { locale, timeZone, day }: { locale: Locale; timeZone: string; day: string },
): GameView {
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
  if (state === "pre") {
    view.time = new Intl.DateTimeFormat(intlLocale[locale], {
      // "7:30 PM", or "19:30" and "08:00" in Chinese, as Beijing times are written elsewhere.
      hour: locale === "zh" ? "2-digit" : "numeric",
      minute: "2-digit",
      hourCycle: locale === "zh" ? "h23" : undefined,
      timeZone,
    }).format(new Date(game.date));
    view.dayShift = daysBetween(day, dayIn(game.date, timeZone));
  } else if (state === "in") {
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
