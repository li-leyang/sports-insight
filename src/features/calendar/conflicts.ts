/**
 * Clashes in her plans, worked out from the games she covers, her events, her trips and flights, and the travel
 * days her games call for, each at its real time in its own time zone:
 *
 * - two cities in one day: two covered games on one day in different cities;
 * - back to back in two cities: covered games on consecutive days more than a three-hour drive apart;
 * - two cities on one trip: a trip (from Trips) whose games aren't all in its city (the Knicks and the Nets are
 *   one city, the Lakers and the Clippers too);
 * - at the same time: a game, an event or a flight while she is busy with another;
 * - on a travel day: an event on a day she spends getting somewhere.
 *
 * Each clash says how it could be resolved (keep one, move or shorten the travel, split a trip with a travel day
 * between its cities) and can be kept on purpose, by its key. Pure, so the calendar runs it as she drags or
 * types and the server runs it before saving. Unit tested in tests/unit/calendar-conflicts.test.ts.
 */
import type { Flight, Trip } from "@/features/trips/types";
import { airportTimeZone } from "@/lib/airports";
import type { Game } from "@/lib/nba/types";
import { tripSpan } from "./day-tile";
import { driveBetween, shortDrive, type Drive } from "./drive";
import { knownCity, sameCity } from "./metros";
import { dayIn, eachDay, zonedInstant, type UserEvent } from "./model";
import {
  addDays,
  buildStays,
  daysBetween,
  legOf,
  stopsOf,
  travelDays,
  type GamePlace,
  type Stay,
  type TravelDay,
  type TravelDestination,
  type TravelLeg,
  type TravelMove,
} from "./stays";

const MINUTE = 60_000;

/**
 * Covering a game takes her from the locker rooms opening (two hours before tip-off) to the post-game
 * interviews (about an hour after a game that runs about two hours).
 */
const GAME_BEFORE = 120 * MINUTE;
const GAME_AFTER = 180 * MINUTE;
/**
 * The game itself, tip-off to the final buzzer and a little before: an interview or a practice fits around it
 * (before tip-off, or after the final), but not during it.
 */
const GAME_CORE_BEFORE = 30 * MINUTE;
const GAME_CORE_AFTER = 150 * MINUTE;
/** At the airport an hour before a flight; a flight without an arrival time takes three hours. */
const FLIGHT_BEFORE = 60 * MINUTE;
const FLIGHT_DEFAULT = 180 * MINUTE;
/** A travel day without a booked flight takes her waking day; on a game day, the morning before the game. */
const TRAVEL_DAY = { from: "07:00", to: "21:00" };
const TRAVEL_MORNING = "06:00";

/** How long an event lasts when she gives a start but no end. All-day events have no time to clash. */
const EVENT_MINUTES: Record<UserEvent["type"], number> = {
  interview: 60,
  // A shootaround or a team's practice: about two hours.
  practice: 120,
  // A game she goes to without covering it: tip-off to the final horn.
  other_game: 180,
  personal: 60,
  other: 60,
  travel: 180,
  key: 0,
};

/**
 * Events that are work at a game (an interview, a shootaround the morning of it) fit around it; others need the
 * whole visit.
 */
const AROUND_GAMES = new Set<UserEvent["type"]>(["interview", "practice"]);

export interface PlanInput {
  /** The games she covers. */
  games: Game[];
  events: UserEvent[];
  trips: Trip[];
  /** Her changes to the travel days her games call for. */
  moves?: readonly TravelMove[];
  /** Where she goes after a stay instead of home, when she changed it. */
  destinations?: readonly TravelDestination[];
  /** Her home city, with its time zone. */
  home: GamePlace;
  /** Where each trip is, by trip id, when its city is known. */
  tripPlaces?: Record<string, GamePlace>;
  /** Where a game is played. */
  placeOf: (game: Game) => GamePlace | undefined;
  /** Keys of the clashes she keeps on purpose. */
  acks?: ReadonlySet<string>;
}

/** Her plans with the stays and travel days worked out from them. */
export interface Plan extends PlanInput {
  stays: Stay[];
  travel: TravelDay[];
}

export function buildPlan(input: PlanInput): Plan {
  const homeAt = { lat: input.home.lat, lon: input.home.lon };
  const stays = buildStays(input.games, input.placeOf, homeAt, input.trips.map(tripSpan));
  return { ...input, stays, travel: travelDays(stays, input.moves, input.destinations) };
}

/** One of the things in a clash. */
export type Party =
  | { kind: "game"; id: string; game: Game; place?: GamePlace; day: string }
  | { kind: "event"; id: string; event: UserEvent }
  | { kind: "flight"; id: string; flight: Flight; trip: Pick<Trip, "id" | "name" | "city"> }
  | { kind: "travel"; id: string; travel: TravelDay; leg: TravelLeg }
  | { kind: "trip"; id: string; trip: Trip; place?: GamePlace };

export type ConflictKind = "twoCities" | "backToBack" | "tripCities" | "sameTime" | "travelDay";

/** A way out of a clash, as the calendar offers it. */
export type Resolution =
  | { kind: "removeGame"; gameId: string }
  | { kind: "deleteEvent"; eventId: string }
  | { kind: "editEvent"; eventId: string }
  | { kind: "moveTravel"; stayId: string; leg: TravelLeg["leg"]; day: string }
  | { kind: "setTripDates"; tripId: string; startsOn: string; endsOn: string }
  /** Ends the trip on `travelDay` and starts a new one in `city` that day: a travel day between the cities. */
  | { kind: "splitTrip"; tripId: string; travelDay: string; city: string; part: "before" | "after" }
  | { kind: "keep" };

export interface Conflict {
  /** The kind and what clashes; keeping a clash saves this. */
  key: string;
  kind: ConflictKind;
  /** "hard": she can't be in both places; "soft": worth a look, like an interview on a travel day. */
  severity: "hard" | "soft";
  /** The days it shows on, in order. */
  days: string[];
  parties: Party[];
  /** For a trip in two cities: the trip's own city, and the games outside it. */
  tripCity?: string;
  outside?: string[];
  /** For games back to back in two cities: the drive between them. */
  drive?: Drive;
  resolutions: Resolution[];
  /** She chose to keep it. */
  kept: boolean;
}

export function conflictKey(kind: ConflictKind, ids: string[]): string {
  return `${kind}:${[...new Set(ids)].sort().join("+")}`;
}

/**
 * Where she wakes up on a day: in a stay between travelling there and leaving, in a city she went on to after
 * one, on a trip, else at home.
 */
export function placeOn(plan: Plan, day: string): GamePlace {
  for (const stay of plan.stays) {
    if (stay.atHome) continue;
    const inDay = plan.travel.find((t) => t.to?.id === stay.id)?.day ?? stay.firstDay;
    const outDay = plan.travel.find((t) => t.from?.id === stay.id)?.day ?? addDays(stay.lastDay, 1);
    if (inDay < day && day <= outDay) return stay.place;
  }
  for (const stop of stopsOf(plan.travel)) if (stop.from < day && day <= stop.to) return stop.place;
  for (const trip of plan.trips) {
    const place = plan.tripPlaces?.[trip.id];
    const span = tripSpan(trip);
    if (place && span.startsOn < day && day <= span.endsOn) return place;
  }
  return plan.home;
}

/** Where her events happen on a day: at her game that day, else where she wakes up. */
function placeOfEvents(plan: Plan, day: string): GamePlace {
  for (const game of plan.games) {
    const place = plan.placeOf(game);
    if (place && dayIn(game.date, place.timeZone) === day) return place;
  }
  return placeOn(plan, day);
}

interface Block {
  party: Party;
  start: number;
  end: number;
  day: string;
  /** Getting somewhere: a travel day without a booked flight, or a travel event of hers. */
  travel?: boolean;
  /** An all-day event: no time to clash with, but it does fill a travel day. */
  allDay?: boolean;
  /** For games: the game itself, without the time around it. */
  core?: { start: number; end: number };
}

function gameParty(plan: Pick<PlanInput, "placeOf">, game: Game): Extract<Party, { kind: "game" }> {
  const place = plan.placeOf(game);
  return { kind: "game", id: `game:${game.id}`, game, place, day: place ? dayIn(game.date, place.timeZone) : "" };
}

function gameBlocks(plan: Plan): Block[] {
  return plan.games.flatMap((game) => {
    const party = gameParty(plan, game);
    if (!party.place) return [];
    const tip = Date.parse(game.date);
    return [
      {
        party,
        day: party.day,
        start: tip - GAME_BEFORE,
        end: tip + GAME_AFTER,
        core: { start: tip - GAME_CORE_BEFORE, end: tip + GAME_CORE_AFTER },
      },
    ];
  });
}

function eventBlocks(plan: Plan, event: UserEvent): Block[] {
  if (event.type === "key") return [];
  const party: Party = { kind: "event", id: `event:${event.id}`, event };
  const at = knownCity(event.location);
  return eachDay(event.startsOn, event.endsOn ?? event.startsOn).map((day) => {
    const zone = (at ?? placeOfEvents(plan, day)).timeZone;
    if (!event.startTime) {
      return {
        party,
        day,
        start: zonedInstant(day, "00:00", zone),
        end: zonedInstant(addDays(day, 1), "00:00", zone),
        allDay: true,
        travel: event.type === "travel",
      };
    }
    const start = zonedInstant(day, event.startTime, zone);
    let end = event.endTime ? zonedInstant(day, event.endTime, zone) : start + EVENT_MINUTES[event.type] * MINUTE;
    if (end <= start) end += 24 * 60 * MINUTE; // ends after midnight
    return { party, day, start, end, travel: event.type === "travel" };
  });
}

function flightBlocks(plan: Plan): Block[] {
  return plan.trips.flatMap((trip) =>
    trip.flights.map((flight) => {
      const day = flight.departsAt.slice(0, 10);
      const fromZone = airportTimeZone(flight.fromAirport) ?? placeOn(plan, day).timeZone;
      const toZone = airportTimeZone(flight.toAirport) ?? plan.tripPlaces?.[trip.id]?.timeZone ?? fromZone;
      const departs = zonedInstant(day, flight.departsAt.slice(11, 16), fromZone);
      const arrives = flight.arrivesAt
        ? zonedInstant(flight.arrivesAt.slice(0, 10), flight.arrivesAt.slice(11, 16), toZone)
        : departs + FLIGHT_DEFAULT;
      const party: Party = {
        kind: "flight",
        id: `flight:${flight.id}`,
        flight,
        trip: { id: trip.id, name: trip.name, city: trip.city },
      };
      return { party, day, start: departs - FLIGHT_BEFORE, end: Math.max(arrives, departs) };
    }),
  );
}

/**
 * The travel days her games call for, where no flight or travel event of hers already says how she goes: the
 * waking day, or on a game day the morning before it.
 */
function travelBlocks(plan: Plan): Block[] {
  const flightDays = new Set(plan.trips.flatMap((t) => t.flights.map((f) => f.departsAt.slice(0, 10))));
  const travelEventDays = new Set(
    plan.events.filter((e) => e.type === "travel").flatMap((e) => eachDay(e.startsOn, e.endsOn ?? e.startsOn)),
  );
  return plan.travel.flatMap((travel) => {
    if (flightDays.has(travel.day) || travelEventDays.has(travel.day)) return [];
    const leg = legOf(travel);
    const party: Party = { kind: "travel", id: `travel:${leg.stayId}:${leg.leg}`, travel, leg };
    const zone = placeOn(plan, travel.day).timeZone;
    const tonight = travel.to && travel.to.firstDay === travel.day ? travel.to.games[0] : undefined;
    const lastNight = travel.from && travel.from.lastDay === travel.day ? travel.from.games.at(-1) : undefined;
    let start = zonedInstant(travel.day, TRAVEL_DAY.from, zone);
    let end = zonedInstant(travel.day, TRAVEL_DAY.to, zone);
    if (tonight) {
      start = zonedInstant(travel.day, TRAVEL_MORNING, zone);
      end = Date.parse(tonight.date) - GAME_BEFORE;
    } else if (lastNight) {
      // Leaving right after the last game: the red-eye.
      start = Date.parse(lastNight.date) + GAME_AFTER;
      end = start + FLIGHT_DEFAULT;
    }
    return end > start ? [{ party, day: travel.day, start, end, travel: true }] : [];
  });
}

const isWork = (b: Block) => b.party.kind === "event" && AROUND_GAMES.has(b.party.event.type);
/** Getting somewhere: a travel day, a travel event of hers, or a flight. */
const isTravel = (b: Block) => Boolean(b.travel) || b.party.kind === "flight";

/** Whether two blocks clash, and how. */
function clash(a: Block, b: Block): "sameTime" | "travelDay" | undefined {
  if (a.party.id === b.party.id || !overlaps(a, b)) return undefined;
  // Two ways of getting there on one day (a flight and the travel day it books) are one trip.
  if (isTravel(a) && isTravel(b)) return undefined;
  // The travel days her games call for are planned around those games.
  if ((a.party.kind === "travel" && b.party.kind === "game") || (a.party.kind === "game" && b.party.kind === "travel"))
    return undefined;
  if (a.allDay || b.allDay) {
    // An all-day event has no time to clash with anything; it only fills a day she spends travelling.
    const travel = isTravel(a) ? a : isTravel(b) ? b : undefined;
    const other = travel === a ? b : a;
    return travel && other.party.kind === "event" ? "travelDay" : undefined;
  }
  const game = a.party.kind === "game" ? a : b.party.kind === "game" ? b : undefined;
  const other = game === a ? b : a;
  // An interview fits around a game, before tip-off or after the final, just not during it.
  if (game?.core && isWork(other)) return overlaps(game.core, other) ? "sameTime" : undefined;
  return a.party.kind === "travel" || b.party.kind === "travel" ? "travelDay" : "sameTime";
}

const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) =>
  a.start < b.end && b.start < a.end;

/** Days a travel day could move to instead, nearest first, within the days her games leave for it. */
function travelAlternatives(plan: Plan, travel: TravelDay, avoid: ReadonlySet<string>): string[] {
  const { leg, stayId } = legOf(travel);
  const index = plan.stays.findIndex((s) => s.id === stayId);
  const stay = plan.stays[index];
  const prev = plan.stays[index - 1];
  const next = plan.stays[index + 1];
  // To a stay: after the game before it, and by its first game day (the morning of). From one: after its
  // last game (the night of), and before the next stay's first game day. Home from a city she went on to:
  // after getting there, within the week.
  const arrived = leg === "back" ? plan.travel.find((t) => t.from?.id === stayId && t.toCity)?.day : undefined;
  const [lo, hi] =
    leg === "in"
      ? [prev ? prev.lastDay : addDays(stay.firstDay, -7), stay.firstDay]
      : leg === "out"
        ? [stay.lastDay, next ? next.firstDay : addDays(stay.lastDay, 7)]
        : [addDays(arrived ?? travel.day, 1), addDays(arrived ?? travel.day, 7)];
  const busy = new Set(avoid);
  return [addDays(travel.day, -1), addDays(travel.day, 1), addDays(travel.day, -2), addDays(travel.day, 2)].filter(
    (day) => day >= lo && day <= hi && !busy.has(day),
  );
}

/** Every clash in her plans, in date order. */
export function findConflicts(plan: Plan): Conflict[] {
  const acks = plan.acks ?? new Set<string>();
  const out = new Map<string, Conflict>();
  const add = (c: Omit<Conflict, "kept" | "key"> & { key?: string }) => {
    const key =
      c.key ??
      conflictKey(
        c.kind,
        c.parties.map((p) => p.id),
      );
    const known = out.get(key);
    if (known) {
      known.days = [...new Set([...known.days, ...c.days])].sort();
      return;
    }
    out.set(key, { ...c, key, days: [...c.days].sort(), kept: acks.has(key) });
  };

  const games = plan.games.map((g) => gameParty(plan, g)).filter((g) => g.place);

  // Two covered games on one day in two cities.
  const twoCityPairs = new Set<string>();
  const byDay = new Map<string, typeof games>();
  for (const g of games) byDay.set(g.day, [...(byDay.get(g.day) ?? []), g]);
  for (const [day, list] of byDay) {
    if (list.length < 2) continue;
    const first = list[0];
    if (list.every((g) => sameCity(g.place!, first.place!))) continue;
    for (const a of list)
      for (const b of list) if (a !== b && !sameCity(a.place!, b.place!)) twoCityPairs.add(`${a.id}|${b.id}`);
    add({
      kind: "twoCities",
      severity: "hard",
      days: [day],
      parties: list,
      resolutions: [...list.map((g) => ({ kind: "removeGame" as const, gameId: g.game.id })), { kind: "keep" }],
    });
  }

  // Covered games on consecutive days in two cities: normally not planned, unless a short drive apart (she drives
  // over the morning after). Her own travel days can't fix that: one of the games has to go, or she keeps both.
  for (const [day, list] of byDay) {
    const nextDay = byDay.get(addDays(day, 1)) ?? [];
    for (const a of list)
      for (const b of nextDay) {
        if (sameCity(a.place!, b.place!)) continue;
        const drive = driveBetween(a.place!, b.place!);
        if (shortDrive(drive)) continue;
        add({
          kind: "backToBack",
          severity: "hard",
          days: [a.day, b.day],
          parties: [a, b],
          drive,
          resolutions: [
            { kind: "removeGame", gameId: b.game.id },
            { kind: "removeGame", gameId: a.game.id },
            { kind: "keep" },
          ],
        });
      }
  }

  // A trip whose games aren't all in its city.
  for (const trip of plan.trips) {
    const span = tripSpan(trip);
    const homeAt = plan.home;
    const inTrip = games.filter(
      (g) =>
        g.day >= span.startsOn &&
        g.day <= span.endsOn &&
        // A home game on the day she leaves or gets back is before or after the trip.
        !((g.day === span.startsOn || g.day === span.endsOn) && sameCity(g.place!, homeAt)),
    );
    if (!inTrip.length) continue;
    const tripPlace = plan.tripPlaces?.[trip.id];
    const anchor = tripPlace ?? inTrip[0].place!;
    const outside = inTrip.filter((g) => !sameCity(g.place!, anchor));
    if (!outside.length) continue;
    const inside = inTrip.filter((g) => !outside.includes(g));
    const tripParty: Party = { kind: "trip", id: `trip:${trip.id}`, trip, place: tripPlace };
    const resolutions: Resolution[] = outside.map((g) => ({ kind: "removeGame", gameId: g.game.id }));
    // Games elsewhere all after (or all before) the trip city's: a travel day between them splits the trip.
    const otherCity = outside[0].place!;
    const oneOtherCity = outside.every((g) => sameCity(g.place!, otherCity));
    const lastIn = inside.at(-1)?.day ?? span.startsOn;
    const firstIn = inside[0]?.day ?? span.endsOn;
    const firstOut = outside[0].day;
    const lastOut = outside.at(-1)!.day;
    if (oneOtherCity && firstOut > lastIn) {
      const travelDay = daysBetween(lastIn, firstOut) >= 2 ? addDays(lastIn, 1) : firstOut;
      resolutions.push({ kind: "splitTrip", tripId: trip.id, travelDay, city: otherCity.city, part: "after" });
      const lastFlight = trip.flights
        .map((f) => f.departsAt.slice(0, 10))
        .sort()
        .at(-1);
      if (travelDay < firstOut && (!lastFlight || lastFlight <= travelDay))
        resolutions.push({ kind: "setTripDates", tripId: trip.id, startsOn: trip.startsOn, endsOn: travelDay });
    } else if (oneOtherCity && lastOut < firstIn) {
      const travelDay = daysBetween(lastOut, firstIn) >= 2 ? addDays(lastOut, 1) : firstIn;
      resolutions.push({ kind: "splitTrip", tripId: trip.id, travelDay, city: otherCity.city, part: "before" });
      const firstFlight = trip.flights.map((f) => f.departsAt.slice(0, 10)).sort()[0];
      const startsOn = addDays(firstIn, -1);
      if (startsOn > lastOut && (!firstFlight || firstFlight >= startsOn))
        resolutions.push({ kind: "setTripDates", tripId: trip.id, startsOn, endsOn: trip.endsOn });
    }
    resolutions.push({ kind: "keep" });
    add({
      key: conflictKey("tripCities", [tripParty.id, ...outside.map((g) => g.id)]),
      kind: "tripCities",
      severity: "hard",
      // On the days of the games elsewhere: those are what don't fit the trip.
      days: [...new Set(outside.map((g) => g.day))],
      parties: [tripParty, ...inside, ...outside],
      tripCity: anchor.city,
      outside: outside.map((g) => g.id),
      resolutions,
    });
  }

  // Anything at the same time as anything else.
  const blocks = [
    ...gameBlocks(plan),
    ...plan.events.flatMap((e) => eventBlocks(plan, e)),
    ...flightBlocks(plan),
    ...travelBlocks(plan),
  ].sort((a, b) => a.start - b.start);
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length && blocks[j].start < blocks[i].end; j++) {
      const [a, b] = [blocks[i], blocks[j]];
      const kind = clash(a, b);
      if (!kind) continue;
      if (twoCityPairs.has(`${a.party.id}|${b.party.id}`)) continue; // already the bigger clash
      const parties = [a.party, b.party];
      const bothPlaces = a.party.kind === "game" && b.party.kind === "game";
      const hard = bothPlaces || (parties.some((p) => p.kind === "flight") && parties.some((p) => p.kind === "game"));
      add({
        kind,
        severity: kind === "travelDay" || !hard ? "soft" : "hard",
        days: [a.day, b.day],
        parties,
        resolutions: resolutionsFor(plan, parties, kind),
      });
    }
  }
  return [...out.values()].sort((a, b) => a.days[0].localeCompare(b.days[0]) || a.key.localeCompare(b.key));
}

function resolutionsFor(plan: Plan, parties: Party[], kind: ConflictKind): Resolution[] {
  const out: Resolution[] = [];
  for (const p of parties) {
    if (p.kind === "travel") {
      // Out of the way of what else is on: the other party's days, and her game days.
      const avoid = new Set(plan.games.map((g) => gameParty(plan, g).day));
      for (const other of parties)
        if (other.kind === "event")
          for (const d of eachDay(other.event.startsOn, other.event.endsOn ?? other.event.startsOn)) avoid.add(d);
      // The morning of the first game is a fine travel day, game or not.
      if (p.travel.to) avoid.delete(p.travel.to.firstDay);
      if (p.travel.from) avoid.delete(p.travel.from.lastDay);
      for (const day of travelAlternatives(plan, p.travel, avoid).slice(0, 2))
        out.push({ kind: "moveTravel", stayId: p.leg.stayId, leg: p.leg.leg, day });
    }
  }
  for (const p of parties) {
    if (p.kind === "game") out.push({ kind: "removeGame", gameId: p.game.id });
    if (p.kind === "event") {
      out.push({ kind: "editEvent", eventId: p.event.id });
      if (kind !== "travelDay") out.push({ kind: "deleteEvent", eventId: p.event.id });
    }
  }
  out.push({ kind: "keep" });
  return out;
}

/**
 * The clashes in `after` that `before` didn't have and involve `id` (e.g. "game:401", or any of several), not
 * kept already.
 */
export function newConflicts(before: Conflict[], after: Conflict[], id: string | readonly string[]): Conflict[] {
  const known = new Set(before.map((c) => c.key));
  const ids = new Set(typeof id === "string" ? [id] : id);
  return after.filter((c) => !known.has(c.key) && !c.kept && c.parties.some((p) => ids.has(p.id)));
}

/** Clashes by the days they show on. */
export function conflictsByDay(conflicts: Conflict[]): Map<string, Conflict[]> {
  const map = new Map<string, Conflict[]>();
  for (const c of conflicts)
    for (const day of c.days) {
      const list = map.get(day);
      if (list) list.push(c);
      else map.set(day, [c]);
    }
  return map;
}
