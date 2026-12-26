import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Trip } from "./types";

const opt = (v: string | null) => v ?? undefined;
/** Postgres returns "2026-12-28T19:05:00"; forms and display use minutes precision. */
const minutes = (v: string) => v.slice(0, 16);

export async function getTrips(): Promise<Trip[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const [trips, flights, hotels] = await Promise.all([
    supabase.from("trips").select("id, name, city, starts_on, ends_on").order("starts_on"),
    supabase
      .from("flights")
      .select("id, trip_id, airline, flight_number, from_airport, to_airport, departs_at, arrives_at, confirmation")
      .order("departs_at"),
    supabase.from("hotels").select("id, trip_id, name, address, check_in, check_out, confirmation").order("check_in"),
  ]);
  const error = trips.error ?? flights.error ?? hotels.error;
  if (error) throw new Error(`Could not load trips: ${error.message}`);
  const flightRows = flights.data ?? [];
  const hotelRows = hotels.data ?? [];
  return (trips.data ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    city: opt(t.city),
    startsOn: t.starts_on,
    endsOn: t.ends_on,
    flights: flightRows
      .filter((f) => f.trip_id === t.id)
      .map((f) => ({
        id: f.id,
        airline: opt(f.airline),
        flightNumber: opt(f.flight_number),
        fromAirport: opt(f.from_airport),
        toAirport: opt(f.to_airport),
        departsAt: minutes(f.departs_at),
        arrivesAt: f.arrives_at ? minutes(f.arrives_at) : undefined,
        confirmation: opt(f.confirmation),
      })),
    hotels: hotelRows
      .filter((h) => h.trip_id === t.id)
      .map((h) => ({
        id: h.id,
        name: h.name,
        address: opt(h.address),
        checkIn: h.check_in,
        checkOut: h.check_out,
        confirmation: opt(h.confirmation),
      })),
  }));
}
