/**
 * A booked trip's route from its flights: each flight she still takes as one leg, in order, with the cities its
 * airports serve. Pure, unit tested in tests/unit/trip-route.test.ts.
 */
import { airportCity } from "@/lib/airports";
import type { Flight } from "./types";

export interface RouteLeg {
  /** Local `YYYY-MM-DD` the flight leaves. */
  day: string;
  /** English city names, or the airport code when it isn't a listed airport. */
  from: string;
  to: string;
}

/** The legs of a trip with two or more flights (one is already its own card); cancelled flights don't count. */
export function flightRoute(flights: readonly Flight[]): RouteLeg[] {
  const taken = flights
    .filter((f) => !f.cancelled && f.fromAirport && f.toAirport)
    .sort((a, b) => a.departsAt.localeCompare(b.departsAt));
  if (taken.length < 2) return [];
  const city = (code: string) => airportCity(code) ?? code.toUpperCase();
  return taken.map((f) => ({ day: f.departsAt.slice(0, 10), from: city(f.fromAirport!), to: city(f.toAirport!) }));
}
