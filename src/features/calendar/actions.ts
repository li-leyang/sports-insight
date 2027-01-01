"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getProfile } from "@/features/profile/api";
import { getTrips } from "@/features/trips/api";
import { tripSchema } from "@/features/trips/schema";
import type { Trip } from "@/features/trips/types";
import { requireUserClient } from "@/lib/auth";
import { getTeamSchedule } from "@/lib/espn/client";
import type { Game } from "@/lib/nba/types";
import { findConflicts, newConflicts, type Conflict } from "./conflicts";
import { sameCity } from "./metros";
import { dayIn } from "./model";
import { gamePlace } from "./places";
import { loadPlanData, placeOfCity } from "./plan";
import { draftParties, NEW_ID, planOf, withDraft, type Draft, type PlanData } from "./plan-data";
import { addDays, type TravelDestination, type TravelLeg } from "./stays";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^\d{2}:\d{2}$/);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);
/** A checkbox-like form field: "1" when set. */
const flag = (v: FormDataEntryValue | null) => v === "1";

const eventSchema = z
  .object({
    id: z.uuid().optional(),
    title: z.string().trim().min(1).max(200),
    type: z.enum(["travel", "interview", "practice", "other_game", "key", "personal", "other"]),
    starts_on: day,
    ends_on: z.union([day, z.literal("")]).transform((v) => v || null),
    start_time: z.union([time, z.literal("")]).transform((v) => v || null),
    end_time: z.union([time, z.literal("")]).transform((v) => v || null),
    location: optionalText(200),
    notes: optionalText(2000),
  })
  .refine((e) => !e.ends_on || e.ends_on >= e.starts_on, { path: ["ends_on"] })
  .refine((e) => !e.end_time || e.start_time, { path: ["end_time"] });

/** A travel day the event form moves out of the event's way (see EventForm). */
const travelMoveSchema = z.object({
  stay: z.string().regex(/^[0-9]{1,20}$/),
  leg: z.enum(["in", "out", "back"]),
  day,
});

/**
 * Games and events show on Today and the calendar only. Refreshing just those pages keeps the cached ESPN
 * data behind every other page (players, teams, rankings) warm.
 */
function refreshCalendarPages() {
  revalidatePath("/[locale]", "page");
  revalidatePath("/[locale]/calendar", "page");
}

function refreshTripPages() {
  refreshCalendarPages();
  revalidatePath("/[locale]/trips", "page");
}

/** A save that would clash and wasn't confirmed comes back with the clashes, and nothing saved. */
export type GuardedResult = { ok: boolean; error?: "invalid" | "save" | "place"; conflicts?: Conflict[] };

async function myPlan(from: string, to = from): Promise<PlanData> {
  const { user } = await requireUserClient();
  const [profile, trips] = await Promise.all([getProfile(user.id), getTrips()]);
  // Her changes are optional reads here too (src/lib/supabase/optional.ts): without them the clash checks see
  // what her games call for, and a save still goes ahead.
  return (await loadPlanData(from, to, { home: profile.home, trips })).plan;
}

/**
 * Checks a change against her plans before it is saved: the clashes it brings that she hasn't kept. With
 * `keep`, she has seen them and saves anyway, and they are kept under the saved item's id.
 */
async function guard(
  data: PlanData,
  draft: Draft,
  keep: boolean,
  save: () => Promise<string | undefined>,
): Promise<GuardedResult> {
  const before = findConflicts(planOf(data));
  const fresh = newConflicts(before, findConflicts(planOf(withDraft(data, draft))), draftParties(data, draft));
  if (fresh.length && !keep) return { ok: false, conflicts: fresh };
  const id = await save();
  if (id === undefined) return { ok: false, error: "save" };
  if (fresh.length) {
    const saved = withId(draft, id);
    const kept = newConflicts(before, findConflicts(planOf(withDraft(data, saved))), draftParties(data, saved));
    await keepConflicts(kept.map((c) => c.key));
  }
  refreshCalendarPages();
  return { ok: true };
}

/** A draft under the id it was saved with. */
function withId(draft: Draft, id: string): Draft {
  if (draft.kind === "event") return { ...draft, event: { ...draft.event, id } };
  if (draft.kind === "trip") return { ...draft, trip: { ...draft.trip, id } };
  return draft;
}

async function keepConflicts(keys: string[]) {
  if (!keys.length) return;
  const { supabase } = await requireUserClient();
  const { error } = await supabase.from("calendar_conflict_acks").upsert(
    keys.map((conflict_key) => ({ conflict_key })),
    { onConflict: "user_id,conflict_key", ignoreDuplicates: true },
  );
  if (error) throw new Error(`Could not keep the clash: ${error.message}`);
}

export async function saveEvent(_prev: GuardedResult, form: FormData): Promise<GuardedResult> {
  const parsed = eventSchema.safeParse({
    id: form.get("id") || undefined,
    title: form.get("title") ?? "",
    type: form.get("type") ?? "personal",
    starts_on: form.get("starts_on") ?? "",
    ends_on: form.get("ends_on") ?? "",
    start_time: form.get("start_time") ?? "",
    end_time: form.get("end_time") ?? "",
    location: form.get("location") ?? "",
    notes: form.get("notes") ?? "",
  });
  if (!parsed.success) return { ok: false, error: "invalid" };
  const move = form.get("travel_day")
    ? travelMoveSchema.safeParse({
        stay: form.get("travel_stay"),
        leg: form.get("travel_leg"),
        day: form.get("travel_day"),
      })
    : undefined;
  if (move && !move.success) return { ok: false, error: "invalid" };
  const { supabase } = await requireUserClient();
  const { id, ...values } = parsed.data;
  let data = await myPlan(values.starts_on, values.ends_on ?? values.starts_on);
  // Moving the travel day out of the event's way is part of the save, so it is checked with it.
  if (move?.success)
    data = withDraft(data, { kind: "move", move: { stayId: move.data.stay, leg: move.data.leg, day: move.data.day } });
  const event = {
    id: id ?? NEW_ID,
    title: values.title,
    type: values.type,
    startsOn: values.starts_on,
    endsOn: values.ends_on ?? undefined,
    startTime: values.start_time ?? undefined,
    endTime: values.end_time ?? undefined,
    location: values.location ?? undefined,
  };
  return guard(data, { kind: "event", event }, flag(form.get("keep")), async () => {
    if (move?.success) await saveTravelMove(move.data.stay, move.data.leg, move.data.day);
    const { data: row, error } = id
      ? await supabase.from("events").update(values).eq("id", id).select("id").single()
      : await supabase.from("events").insert(values).select("id").single();
    return error ? undefined : row.id;
  });
}

export async function deleteEvent(id: string): Promise<void> {
  const { supabase } = await requireUserClient();
  const { error } = await supabase.from("events").delete().eq("id", z.uuid().parse(id));
  if (error) throw new Error(`Could not delete event: ${error.message}`);
  refreshCalendarPages();
}

const espnId = z.string().regex(/^[0-9]{1,20}$/);

/**
 * Adds a game she covers. The game must be on that team's schedule. A game that clashes with her plans (a
 * second city on a trip, two cities in a day, two things at once) is refused with the clashes, unless she
 * keeps them.
 */
export async function addMyGame(gameId: string, teamId: string, keep = false): Promise<GuardedResult> {
  const id = espnId.parse(gameId);
  const team = espnId.parse(teamId);
  const game = (await getTeamSchedule(team)).find((g) => g.id === id);
  if (!game) throw new Error("Game not found on that team's schedule");
  const data = await myPlan(dayIn(game.date, gamePlace(game)?.timeZone ?? "America/New_York"));
  const { supabase } = await requireUserClient();
  return guard(data, { kind: "game", game }, keep, async () => {
    const { error } = await supabase
      .from("my_games")
      .upsert({ game_id: id, team_id: team }, { onConflict: "user_id,game_id", ignoreDuplicates: true });
    if (error) throw new Error(`Could not add the game: ${error.message}`);
    return id;
  });
}

export async function removeMyGame(gameId: string): Promise<void> {
  const { supabase } = await requireUserClient();
  const { error } = await supabase.from("my_games").delete().eq("game_id", espnId.parse(gameId));
  if (error) throw new Error(`Could not remove the game: ${error.message}`);
  refreshCalendarPages();
}

/** A team's games still to come, for picking games to cover, with the clashes each would bring. */
export async function listUpcomingGames(
  teamId: string,
): Promise<{ games: Game[]; conflicts: Record<string, Conflict[]> }> {
  await requireUserClient();
  const all = await getTeamSchedule(espnId.parse(teamId));
  const cutoff = Date.now() - 4 * 3_600_000; // a game in progress can still be added
  const games = all.filter((g) => g.state !== "post" && Date.parse(g.date) >= cutoff);
  if (!games.length) return { games, conflicts: {} };
  const data = await myPlan(games[0].date.slice(0, 10), addDays(games.at(-1)!.date.slice(0, 10), 1));
  const before = findConflicts(planOf(data));
  const conflicts: Record<string, Conflict[]> = {};
  for (const game of games) {
    if (data.games.some((g) => g.id === game.id)) continue;
    const after = findConflicts(planOf(withDraft(data, { kind: "game", game })));
    const fresh = newConflicts(before, after, `game:${game.id}`);
    if (fresh.length) conflicts[game.id] = fresh;
  }
  return { games, conflicts };
}

async function saveTravelMove(stayId: string, leg: TravelLeg["leg"], to: string | null) {
  const { supabase } = await requireUserClient();
  const { error } = await supabase
    .from("travel_day_moves")
    .upsert(
      { stay_id: stayId, leg, day: to, updated_at: new Date().toISOString() },
      { onConflict: "user_id,stay_id,leg" },
    );
  if (error) throw new Error(`Could not move the travel day: ${error.message}`);
}

const legSchema = z.object({ stayId: espnId, leg: z.enum(["in", "out", "back"]) });

/** Moves a travel day her games call for to another day, or (null) drops it. */
export async function moveTravelDay(stayId: string, leg: TravelLeg["leg"], to: string | null): Promise<void> {
  const parsed = legSchema.parse({ stayId, leg });
  await saveTravelMove(parsed.stayId, parsed.leg, to === null ? null : day.parse(to));
  refreshCalendarPages();
}

/**
 * A travel day moved to `to`, checked for clashes first like anything else she plans (TravelDayForm, or a stay's
 * edge dragged on the calendar). With `keep`, she has seen them and they are kept.
 *
 * For a stay's travel out, `destination` also says where it takes her: a city she typed (one of the NBA's, else
 * looked up), or null for home again; left out, it stays as it is.
 */
export async function saveTravelDay(
  stayId: string,
  leg: TravelLeg["leg"],
  to: string,
  keep = false,
  destination?: string | null,
): Promise<GuardedResult> {
  const parsed = legSchema.safeParse({ stayId, leg });
  const target = day.safeParse(to);
  const city = z.string().trim().min(1).max(120).nullable().optional().safeParse(destination);
  if (!parsed.success || !target.success || !city.success) return { ok: false, error: "invalid" };
  if (city.data !== undefined && parsed.data.leg !== "out") return { ok: false, error: "invalid" };
  const move = { stayId: parsed.data.stayId, leg: parsed.data.leg, day: target.data };
  const data = await myPlan(target.data);
  let goesTo: TravelDestination | null | undefined;
  if (city.data) {
    const place = await placeOfCity(city.data);
    if (!place) return { ok: false, error: "place" };
    // Her home city is where the travel out goes anyway.
    goesTo = sameCity(place, data.home) ? null : { stayId: move.stayId, place };
  } else if (city.data === null) goesTo = null;
  return guard(data, { kind: "move", move, destination: goesTo }, keep, async () => {
    await saveTravelMove(move.stayId, move.leg, move.day);
    if (goesTo) await saveDestination(goesTo);
    else if (goesTo === null) await dropDestination(move.stayId);
    return move.stayId;
  });
}

async function saveDestination({ stayId, place }: TravelDestination) {
  const { supabase } = await requireUserClient();
  const { error } = await supabase.from("travel_destinations").upsert(
    {
      stay_id: stayId,
      city: place.city,
      lat: place.lat,
      lon: place.lon,
      time_zone: place.timeZone,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,stay_id" },
  );
  if (error) throw new Error(`Could not save where the travel goes: ${error.message}`);
}

/** Home again: the chosen city goes, and the travel day home from it with it. */
async function dropDestination(stayId: string) {
  const { supabase } = await requireUserClient();
  const [dropped, back] = await Promise.all([
    supabase.from("travel_destinations").delete().eq("stay_id", stayId),
    supabase.from("travel_day_moves").delete().eq("stay_id", stayId).eq("leg", "back"),
  ]);
  for (const { error } of [dropped, back])
    if (error) throw new Error(`Could not reset where the travel goes: ${error.message}`);
}

/** Puts a stay's travel out back on going home, as her games call for. */
export async function resetTravelDestination(stayId: string): Promise<void> {
  await dropDestination(espnId.parse(stayId));
  refreshCalendarPages();
}

/** New days for one of her events (its edge dragged on the calendar), checked for clashes first. */
export async function resizeEvent(
  eventId: string,
  startsOn: string,
  endsOn: string,
  keep = false,
): Promise<GuardedResult> {
  const parsed = z
    .object({ id: z.uuid(), starts_on: day, ends_on: day })
    .refine((e) => e.ends_on >= e.starts_on)
    .safeParse({ id: eventId, starts_on: startsOn, ends_on: endsOn });
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { id, starts_on, ends_on } = parsed.data;
  const data = await myPlan(starts_on, ends_on);
  const event = data.events.find((e) => e.id === id);
  if (!event) return { ok: false, error: "invalid" };
  const endsOnOrNull = ends_on === starts_on ? null : ends_on;
  const draft: Draft = { kind: "event", event: { ...event, startsOn: starts_on, endsOn: endsOnOrNull ?? undefined } };
  return guard(data, draft, keep, async () => {
    const { supabase } = await requireUserClient();
    const { error } = await supabase.from("events").update({ starts_on, ends_on: endsOnOrNull }).eq("id", id);
    return error ? undefined : id;
  });
}

/** New dates for a trip (its edge dragged on the calendar), checked for clashes first. */
export async function resizeTrip(
  tripId: string,
  startsOn: string,
  endsOn: string,
  keep = false,
): Promise<GuardedResult> {
  const parsed = z
    .object({ id: z.uuid(), starts_on: day, ends_on: day })
    .refine((t) => t.ends_on >= t.starts_on)
    .safeParse({ id: tripId, starts_on: startsOn, ends_on: endsOn });
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { id, starts_on, ends_on } = parsed.data;
  const data = await myPlan(starts_on, ends_on);
  const trip = data.trips.find((t) => t.id === id);
  if (!trip) return { ok: false, error: "invalid" };
  const draft: Draft = {
    kind: "trip",
    trip: { ...trip, startsOn: starts_on, endsOn: ends_on },
    place: data.tripPlaces[id],
  };
  const result = await guard(data, draft, keep, async () => {
    const { supabase } = await requireUserClient();
    const { error } = await supabase.from("trips").update({ starts_on, ends_on }).eq("id", id);
    return error ? undefined : id;
  });
  if (result.ok) refreshTripPages();
  return result;
}

/** Puts a travel day back on the day her games call for. */
export async function resetTravelDay(stayId: string, leg: TravelLeg["leg"]): Promise<void> {
  const parsed = legSchema.parse({ stayId, leg });
  const { supabase } = await requireUserClient();
  const { error } = await supabase.from("travel_day_moves").delete().eq("stay_id", parsed.stayId).eq("leg", parsed.leg);
  if (error) throw new Error(`Could not reset the travel day: ${error.message}`);
  refreshCalendarPages();
}

const conflictKeySchema = z.string().min(1).max(300);

/** Keeps a clash she knows about: it stays on the calendar, marked as kept, and stops asking. */
export async function keepConflict(key: string): Promise<void> {
  await keepConflicts([conflictKeySchema.parse(key)]);
  refreshCalendarPages();
}

export async function unkeepConflict(key: string): Promise<void> {
  const { supabase } = await requireUserClient();
  const { error } = await supabase
    .from("calendar_conflict_acks")
    .delete()
    .eq("conflict_key", conflictKeySchema.parse(key));
  if (error) throw new Error(`Could not undo: ${error.message}`);
  refreshCalendarPages();
}

/** A trip saved from the calendar: checked for clashes (games in another city) first, like a game. */
export async function saveCalendarTrip(_prev: GuardedResult, form: FormData): Promise<GuardedResult> {
  const parsed = tripSchema.safeParse(
    Object.fromEntries(["id", "name", "city", "starts_on", "ends_on"].map((n) => [n, form.get(n) ?? ""])),
  );
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { supabase } = await requireUserClient();
  const { id, ...values } = parsed.data;
  const data = await myPlan(values.starts_on, values.ends_on);
  const existing = data.trips.find((t) => t.id === id);
  const trip: Trip = {
    id: id || NEW_ID,
    name: values.name,
    city: values.city ?? undefined,
    startsOn: values.starts_on,
    endsOn: values.ends_on,
    flights: existing?.flights ?? [],
    hotels: existing?.hotels ?? [],
  };
  const draft: Draft = { kind: "trip", trip, place: await placeOfCity(trip.city) };
  const result = await guard(data, draft, flag(form.get("keep")), async () => {
    const { data: row, error } = id
      ? await supabase.from("trips").update(values).eq("id", id).select("id").single()
      : await supabase.from("trips").insert(values).select("id").single();
    return error ? undefined : row.id;
  });
  if (result.ok) refreshTripPages();
  return result;
}

/** New dates for a trip (a clash's "shorten the trip"). */
export async function setTripDates(tripId: string, startsOn: string, endsOn: string): Promise<void> {
  const parsed = z
    .object({ id: z.uuid(), starts_on: day, ends_on: day })
    .refine((t) => t.ends_on >= t.starts_on)
    .parse({ id: tripId, starts_on: startsOn, ends_on: endsOn });
  const { supabase } = await requireUserClient();
  const { error } = await supabase
    .from("trips")
    .update({ starts_on: parsed.starts_on, ends_on: parsed.ends_on })
    .eq("id", parsed.id);
  if (error) throw new Error(`Could not change the trip: ${error.message}`);
  refreshTripPages();
}

/**
 * Splits a trip in two cities at a travel day between them: the trip ends that day and a new one in `city`
 * starts it (`part` "after": the new trip is the later part; "before": the earlier). Flights leaving and hotels
 * checking in on the new part's days go with it.
 */
export async function splitTrip(tripId: string, travelDay: string, city: string, part: "before" | "after") {
  const parsed = z
    .object({ id: z.uuid(), day, city: z.string().trim().min(1).max(120), part: z.enum(["before", "after"]) })
    .parse({ id: tripId, day: travelDay, city, part });
  const { supabase } = await requireUserClient();
  const { data: trip, error } = await supabase
    .from("trips")
    .select("id, starts_on, ends_on")
    .eq("id", parsed.id)
    .single();
  if (error) throw new Error(`Could not load the trip: ${error.message}`);
  if (parsed.day < trip.starts_on || parsed.day > trip.ends_on) throw new Error("The travel day is outside the trip");
  const after = parsed.part === "after";
  const { data: added, error: addError } = await supabase
    .from("trips")
    .insert({
      name: `${parsed.city} trip`,
      city: parsed.city,
      starts_on: after ? parsed.day : trip.starts_on,
      ends_on: after ? trip.ends_on : parsed.day,
    })
    .select("id")
    .single();
  if (addError) throw new Error(`Could not split the trip: ${addError.message}`);
  // The flight on the travel day takes her to the later part's city, so it goes with the later part.
  const moved = await Promise.all([
    supabase
      .from("trips")
      .update(after ? { ends_on: parsed.day } : { starts_on: parsed.day })
      .eq("id", trip.id),
    after
      ? supabase.from("flights").update({ trip_id: added.id }).eq("trip_id", trip.id).gte("departs_at", parsed.day)
      : supabase.from("flights").update({ trip_id: added.id }).eq("trip_id", trip.id).lt("departs_at", parsed.day),
    after
      ? supabase.from("hotels").update({ trip_id: added.id }).eq("trip_id", trip.id).gte("check_in", parsed.day)
      : supabase.from("hotels").update({ trip_id: added.id }).eq("trip_id", trip.id).lt("check_in", parsed.day),
  ]);
  for (const { error: moveError } of moved)
    if (moveError) throw new Error(`Could not split the trip: ${moveError.message}`);
  refreshTripPages();
}
