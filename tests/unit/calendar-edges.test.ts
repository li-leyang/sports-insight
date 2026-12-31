import { describe, expect, it } from "vitest";
import { edgeDay, edgeId, eventEdgesOn, resize, travelEdge, tripEdgesOn } from "@/features/calendar/edges";
import type { UserEvent } from "@/features/calendar/model";
import type { Stay, TravelDay } from "@/features/calendar/stays";
import type { Trip } from "@/features/trips/types";

const BOSTON = { city: "Boston", lat: 42.366, lon: -71.062, timeZone: "America/New_York" };
const trip: Trip = {
  id: "t1",
  name: "Boston",
  city: "Boston",
  startsOn: "2027-01-10",
  endsOn: "2027-01-14",
  flights: [],
  hotels: [],
};
const event: UserEvent = { id: "e1", title: "Shootaround", type: "practice", startsOn: "2027-01-05" };
const stay: Stay = {
  id: "401",
  place: BOSTON,
  atHome: false,
  games: [],
  gameDays: ["2027-01-20", "2027-01-22"],
  firstDay: "2027-01-20",
  lastDay: "2027-01-22",
  weatherFrom: "2027-01-18",
  weatherTo: "2027-01-23",
};
const there: TravelDay = { day: "2027-01-19", to: stay };
const back: TravelDay = { day: "2027-01-23", from: stay };

describe("dragging a trip's edges", () => {
  it("moves the start or the end, and saves the new dates", () => {
    const later = resize({ kind: "trip", side: "end", trip }, "2027-01-16", { tripPlaces: { t1: BOSTON } });
    expect(later).toMatchObject({ from: "2027-01-10", to: "2027-01-16", day: "2027-01-16", changed: true });
    expect(later.draft).toEqual({
      kind: "trip",
      trip: { ...trip, endsOn: "2027-01-16" },
      place: BOSTON,
    });
    expect(resize({ kind: "trip", side: "start", trip }, "2027-01-08")).toMatchObject({
      from: "2027-01-08",
      to: "2027-01-14",
    });
  });

  it("never crosses the other edge: a trip is at least a day", () => {
    expect(resize({ kind: "trip", side: "start", trip }, "2027-01-20")).toMatchObject({
      from: "2027-01-14",
      to: "2027-01-14",
      day: "2027-01-14",
    });
    expect(resize({ kind: "trip", side: "end", trip }, "2027-01-01")).toMatchObject({
      from: "2027-01-10",
      to: "2027-01-10",
    });
  });

  it("is unchanged back where it started", () => {
    expect(resize({ kind: "trip", side: "end", trip }, "2027-01-14").changed).toBe(false);
  });

  it("finds the trips that start or end on a day", () => {
    expect(tripEdgesOn("2027-01-10", [trip]).map(edgeId)).toEqual(["trip:t1:start"]);
    expect(tripEdgesOn("2027-01-12", [trip])).toEqual([]);
    const oneDay = { ...trip, id: "t2", startsOn: "2027-02-01", endsOn: "2027-02-01" };
    expect(tripEdgesOn("2027-02-01", [oneDay]).map(edgeId)).toEqual(["trip:t2:start", "trip:t2:end"]);
  });
});

describe("dragging an event's edges", () => {
  it("makes a one-day event run over days, and back to one", () => {
    const longer = resize({ kind: "event", side: "end", event }, "2027-01-07");
    expect(longer).toMatchObject({ from: "2027-01-05", to: "2027-01-07", changed: true });
    expect(longer.draft).toEqual({ kind: "event", event: { ...event, endsOn: "2027-01-07" } });
    const multi = { ...event, endsOn: "2027-01-07" };
    const shorter = resize({ kind: "event", side: "start", event: multi }, "2027-01-09");
    expect(shorter.draft).toEqual({ kind: "event", event: { ...multi, startsOn: "2027-01-07", endsOn: undefined } });
  });

  it("has both edges on a one-day event's day, and one at each end of a longer one", () => {
    expect(eventEdgesOn("2027-01-05", event).map((e) => e.side)).toEqual(["start", "end"]);
    const multi = { ...event, endsOn: "2027-01-07" };
    expect(eventEdgesOn("2027-01-05", multi).map((e) => e.side)).toEqual(["start"]);
    expect(eventEdgesOn("2027-01-06", multi)).toEqual([]);
    expect(edgeDay({ kind: "event", side: "end", event: multi })).toBe("2027-01-07");
  });
});

describe("dragging a stay's edges", () => {
  it("moves the travel day there, which starts the stay, by the morning of its first game", () => {
    const edge = travelEdge(there);
    expect(edge.side).toBe("start");
    expect(edgeId(edge)).toBe("travel:401:in");
    const earlier = resize(edge, "2027-01-17");
    expect(earlier).toMatchObject({ from: "2027-01-17", to: "2027-01-22", day: "2027-01-17", changed: true });
    expect(earlier.draft).toEqual({ kind: "move", move: { stayId: "401", leg: "in", day: "2027-01-17" } });
    // Past the first game, it stops on game day.
    expect(resize(edge, "2027-01-24").day).toBe("2027-01-20");
  });

  it("moves the travel day back, which ends it, from the night of the last game", () => {
    const edge = travelEdge(back);
    expect(edge.side).toBe("end");
    expect(resize(edge, "2027-01-25")).toMatchObject({ from: "2027-01-20", to: "2027-01-25", day: "2027-01-25" });
    expect(resize(edge, "2027-01-15").day).toBe("2027-01-22");
    expect(resize(edge, "2027-01-23").changed).toBe(false);
  });
});
