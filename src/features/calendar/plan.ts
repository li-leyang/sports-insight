import "server-only";

import type { HomeCity } from "@/features/profile/api";
import type { Trip } from "@/features/trips/types";
import { findPlace } from "@/lib/open-meteo/client";
import { optionalRead } from "@/lib/supabase/optional";
import { createClient } from "@/lib/supabase/server";
import { getTimeZone } from "@/lib/time-zone";
import { knownCity, sameCity } from "./metros";
import type { UserEvent } from "./model";
import { getMyGames } from "./my-games";
import type { PlanData } from "./plan-data";
import { addDays, type GamePlace, type TravelDestination, type TravelMove } from "./stays";

/** Clashes are checked this many days either side of what is shown or changed, so a trip over a month's end counts. */
const PLAN_MARGIN_DAYS = 21;

/** Her events overlapping [from, to] (inclusive `YYYY-MM-DD`). */
export async function getEvents(from: string, to: string): Promise<UserEvent[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("events")
    .select("id, title, type, starts_on, start_time, end_time, ends_on, location, notes")
    .lte("starts_on", to)
    .or(`ends_on.gte.${from},and(ends_on.is.null,starts_on.gte.${from})`)
    .order("starts_on");
  if (error) throw new Error(`Could not load events: ${error.message}`, { cause: error });
  return data.map((e) => ({
    id: e.id,
    title: e.title,
    type: e.type,
    startsOn: e.starts_on,
    startTime: e.start_time?.slice(0, 5) ?? undefined,
    endTime: e.end_time?.slice(0, 5) ?? undefined,
    endsOn: e.ends_on ?? undefined,
    location: e.location ?? undefined,
    notes: e.notes ?? undefined,
  }));
}

/** Her changes to the travel days her games call for. */
async function getTravelMoves(): Promise<TravelMove[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("travel_day_moves").select("stay_id, leg, day");
  if (error) throw new Error(`Could not load travel days: ${error.message}`, { cause: error });
  return data.map((m) => ({ stayId: m.stay_id, leg: m.leg, day: m.day }));
}

/** Where she goes after a stay instead of home, when she changed it. */
async function getTravelDestinations(): Promise<TravelDestination[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("travel_destinations").select("stay_id, city, lat, lon, time_zone");
  if (error) throw new Error(`Could not load travel destinations: ${error.message}`, { cause: error });
  return data.map((d) => ({
    stayId: d.stay_id,
    place: { city: d.city, lat: d.lat, lon: d.lon, timeZone: d.time_zone },
  }));
}

/** The clashes she kept on purpose. */
async function getAcks(): Promise<string[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("calendar_conflict_acks").select("conflict_key");
  if (error) throw new Error(`Could not load kept clashes: ${error.message}`, { cause: error });
  return data.map((a) => a.conflict_key);
}

/** A city typed by hand, as a place with a time zone: one of the NBA's cities, else looked up. */
export async function placeOfCity(name: string | undefined): Promise<GamePlace | undefined> {
  if (!name?.trim()) return undefined;
  const known = knownCity(name);
  if (known) return known;
  const found = await findPlace(name).catch(() => undefined);
  return found?.timezone ? { city: found.name, lat: found.lat, lon: found.lon, timeZone: found.timezone } : undefined;
}

/** Her home city with its time zone: the listed city it is in, else the looked-up one, else her device's. */
async function homePlace(home: HomeCity): Promise<GamePlace> {
  const known = knownCity(home.name);
  const zone =
    known && sameCity(known, home)
      ? known.timeZone
      : ((await findPlace(home.name).catch(() => undefined))?.timezone ?? (await getTimeZone()));
  return { city: home.name, lat: home.lat, lon: home.lon, timeZone: zone };
}

async function tripPlaces(trips: Trip[]): Promise<Record<string, GamePlace>> {
  const found = await Promise.all(trips.map(async (t) => [t.id, await placeOfCity(t.city)] as const));
  return Object.fromEntries(found.filter((f): f is [string, GamePlace] => f[1] !== undefined));
}

/** Her changes to what her games call for: moved travel days, cities she goes on to, and the clashes she kept. */
interface PlanChanges {
  moves: TravelMove[];
  destinations: TravelDestination[];
  acks: string[];
  /** Some of them couldn't be read (optional reads only): the page says so. */
  failed: boolean;
}

/**
 * Her changes, as optional reads (src/lib/supabase/optional.ts): without them the calendar still shows what her
 * games call for, and says so. `acks` only when asked for (the clash checks need them).
 */
export async function getPlanChanges({ acks = false } = {}): Promise<PlanChanges> {
  const read = await Promise.all([
    optionalRead("travel_day_moves", getTravelMoves, []),
    optionalRead("travel_destinations", getTravelDestinations, []),
    acks ? optionalRead("calendar_conflict_acks", getAcks, []) : { data: [], failed: false },
  ]);
  return {
    moves: read[0].data,
    destinations: read[1].data,
    acks: read[2].data,
    failed: read.some((r) => r.failed),
  };
}

/**
 * Her plans around [from, to]: every covered game and trip, and her events and changes near those days.
 * `changesFailed`: some of her changes couldn't be read, so the plan has the travel days her games call for and
 * every clash; the clash checks before a save run on that too, as they only warn, and the save still goes ahead.
 */
export async function loadPlanData(
  from: string,
  to: string,
  { home, trips }: { home: HomeCity; trips: Trip[] },
): Promise<{ plan: PlanData; changesFailed: boolean }> {
  const [games, events, changes, homeAt, places] = await Promise.all([
    getMyGames(),
    getEvents(addDays(from, -PLAN_MARGIN_DAYS), addDays(to, PLAN_MARGIN_DAYS)),
    getPlanChanges({ acks: true }),
    homePlace(home),
    tripPlaces(trips),
  ]);
  const { moves, destinations, acks, failed } = changes;
  return {
    plan: { games, events, trips, moves, destinations, acks, home: homeAt, tripPlaces: places },
    changesFailed: failed,
  };
}
