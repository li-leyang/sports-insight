import { describe, expect, it } from "vitest";
import { flightRoute } from "@/features/trips/route";
import type { Flight } from "@/features/trips/types";

const flight = (id: string, from: string, to: string, departsAt: string, patch: Partial<Flight> = {}): Flight => ({
  id,
  fromAirport: from,
  toAirport: to,
  departsAt,
  ...patch,
});

describe("a trip's route", () => {
  it("lists each flight as a leg between cities, in order", () => {
    const legs = flightRoute([
      flight("3", "ORD", "SFO", "2027-01-09T08:00"),
      flight("1", "SFO", "DEN", "2027-01-04T09:00"),
      flight("2", "DEN", "ORD", "2027-01-06T10:00"),
    ]);
    expect(legs).toEqual([
      { day: "2027-01-04", from: "San Francisco", to: "Denver" },
      { day: "2027-01-06", from: "Denver", to: "Chicago" },
      { day: "2027-01-09", from: "Chicago", to: "San Francisco" },
    ]);
  });

  it("leaves out cancelled flights, and needs two flights to be a route", () => {
    expect(
      flightRoute([
        flight("1", "SFO", "DEN", "2027-01-04T09:00"),
        flight("2", "DEN", "SFO", "2027-01-06T10:00", { cancelled: true }),
      ]),
    ).toEqual([]);
  });

  it("keeps the code of an airport it doesn't know", () => {
    expect(
      flightRoute([flight("1", "SFO", "xyz", "2027-01-04T09:00"), flight("2", "XYZ", "SFO", "2027-01-06T10:00")])[0],
    ).toEqual({
      day: "2027-01-04",
      from: "San Francisco",
      to: "XYZ",
    });
  });
});
