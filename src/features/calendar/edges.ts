/**
 * The edges of what she plans over days, which she can drag to another day: a trip's first and last day, an
 * event's, and a stay's (the travel day there, and the one back). Pure, so the calendar can show where an edge
 * lands, and what it would clash with, while it is dragged. Unit tested in tests/unit/calendar-edges.test.ts.
 */
import type { Trip } from "@/features/trips/types";
import type { UserEvent } from "./model";
import type { Draft, PlanData } from "./plan-data";
import { legOf, type TravelDay } from "./stays";

type EdgeSide = "start" | "end";

export type Edge =
  | { kind: "trip"; side: EdgeSide; trip: Trip }
  | { kind: "event"; side: EdgeSide; event: UserEvent }
  /** The travel day to a stay is its start; the one back home (or on from where she went after it), its end. */
  | { kind: "travel"; side: EdgeSide; travel: TravelDay };

/** A stable id for an edge, for the grip that drags it: "trip:<id>:start", "travel:<stay>:in". */
export function edgeId(edge: Edge): string {
  switch (edge.kind) {
    case "trip":
      return `trip:${edge.trip.id}:${edge.side}`;
    case "event":
      return `event:${edge.event.id}:${edge.side}`;
    case "travel": {
      const { stayId, leg } = legOf(edge.travel);
      return `travel:${stayId}:${leg}`;
    }
  }
}

/** A stay's edge: the travel day to it starts it, the travel day from it ends it. */
export function travelEdge(travel: TravelDay): Edge {
  return { kind: "travel", side: legOf(travel).leg === "in" ? "start" : "end", travel };
}

/** What dragging an edge to a day makes: the span it then covers, and the change to save. */
export interface Resized {
  /** The days it covers, both inclusive. */
  from: string;
  to: string;
  /** The day the dragged edge lands on, after it is kept inside what it can be. */
  day: string;
  draft: Draft;
  /** False when the edge is back where it started. */
  changed: boolean;
}

const min = (a: string, b: string) => (a < b ? a : b);
const max = (a: string, b: string) => (a > b ? a : b);

/**
 * Drags an edge to `day`. An edge never crosses the other one (a trip is at least a day), and a travel day
 * stays on its side of the stay's games: the trip there by the morning of the first, the trip back from the
 * night of the last.
 */
export function resize(edge: Edge, day: string, plan?: Pick<PlanData, "tripPlaces">): Resized {
  switch (edge.kind) {
    case "trip": {
      const { trip, side } = edge;
      const from = side === "start" ? min(day, trip.endsOn) : trip.startsOn;
      const to = side === "end" ? max(day, trip.startsOn) : trip.endsOn;
      return {
        from,
        to,
        day: side === "start" ? from : to,
        draft: { kind: "trip", trip: { ...trip, startsOn: from, endsOn: to }, place: plan?.tripPlaces[trip.id] },
        changed: from !== trip.startsOn || to !== trip.endsOn,
      };
    }
    case "event": {
      const { event, side } = edge;
      const last = event.endsOn ?? event.startsOn;
      const from = side === "start" ? min(day, last) : event.startsOn;
      const to = side === "end" ? max(day, event.startsOn) : last;
      return {
        from,
        to,
        day: side === "start" ? from : to,
        draft: { kind: "event", event: { ...event, startsOn: from, endsOn: to === from ? undefined : to } },
        changed: from !== event.startsOn || to !== last,
      };
    }
    case "travel": {
      const { travel } = edge;
      const leg = legOf(travel);
      if (leg.leg === "back") {
        // Home from a city she went on to: any day, it only ends her time there.
        return { from: day, to: day, day, draft: { kind: "move", move: { ...leg, day } }, changed: day !== travel.day };
      }
      const stay = leg.leg === "in" ? travel.to! : travel.from!;
      const landed = leg.leg === "in" ? min(day, stay.firstDay) : max(day, stay.lastDay);
      return {
        from: leg.leg === "in" ? landed : stay.firstDay,
        to: leg.leg === "in" ? stay.lastDay : landed,
        day: landed,
        draft: { kind: "move", move: { ...leg, day: landed } },
        changed: landed !== travel.day,
      };
    }
  }
}

/** The day an edge is on now. */
export function edgeDay(edge: Edge): string {
  switch (edge.kind) {
    case "trip":
      return edge.side === "start" ? edge.trip.startsOn : edge.trip.endsOn;
    case "event":
      return edge.side === "start" ? edge.event.startsOn : (edge.event.endsOn ?? edge.event.startsOn);
    case "travel":
      return edge.travel.day;
  }
}

/** Her trips' edges on a day: the trips that start or end on it. */
export function tripEdgesOn(day: string, trips: Trip[]): Edge[] {
  return trips.flatMap((trip) => [
    ...(trip.startsOn === day ? [{ kind: "trip", side: "start", trip } as const] : []),
    ...(trip.endsOn === day ? [{ kind: "trip", side: "end", trip } as const] : []),
  ]);
}

/** An event's edges on a day: its first day starts it, its last ends it (a one-day event has both). */
export function eventEdgesOn(day: string, event: UserEvent): Edge[] {
  return [
    ...(event.startsOn === day ? [{ kind: "event", side: "start", event } as const] : []),
    ...((event.endsOn ?? event.startsOn) === day ? [{ kind: "event", side: "end", event } as const] : []),
  ];
}
