/**
 * Her plans as the server loads them and the calendar receives them (plain data), and the Plan the conflict
 * checks run on. The same on both sides, so what the calendar shows is what the server enforces.
 */
import type { Trip } from "@/features/trips/types";
import type { Game } from "@/lib/nba/types";
import { buildPlan, type Plan } from "./conflicts";
import { tripSpan } from "./day-tile";
import type { UserEvent } from "./model";
import { gamePlace } from "./places";
import { buildStays, type GamePlace, type TravelDestination, type TravelMove } from "./stays";

export interface PlanData {
  /** Every game she covers. */
  games: Game[];
  /** Her events around the days shown. */
  events: UserEvent[];
  trips: Trip[];
  moves: TravelMove[];
  /** Where she goes after a stay instead of home. */
  destinations: TravelDestination[];
  /** Keys of the clashes she keeps on purpose. */
  acks: string[];
  home: GamePlace;
  /** Where each trip is, when its city is known. */
  tripPlaces: Record<string, GamePlace>;
}

export function planOf(data: PlanData): Plan {
  return buildPlan({ ...data, placeOf: gamePlace, acks: new Set(data.acks) });
}

/** A draft change laid over her plans, to see what it would clash with before saving it. */
export type Draft =
  | { kind: "game"; game: Game }
  | { kind: "event"; event: UserEvent }
  | { kind: "trip"; trip: Trip; place?: GamePlace }
  /**
   * A travel day moved, and for a stay's travel out, where it takes her: `destination` another city, null home
   * again, left out unchanged.
   */
  | { kind: "move"; move: TravelMove; destination?: TravelDestination | null };

export function withDraft(data: PlanData, draft: Draft): PlanData {
  switch (draft.kind) {
    case "game":
      return data.games.some((g) => g.id === draft.game.id) ? data : { ...data, games: [...data.games, draft.game] };
    case "event":
      return { ...data, events: [...data.events.filter((e) => e.id !== draft.event.id), draft.event] };
    case "trip": {
      const tripPlaces = { ...data.tripPlaces };
      if (draft.place) tripPlaces[draft.trip.id] = draft.place;
      else delete tripPlaces[draft.trip.id];
      return { ...data, trips: [...data.trips.filter((t) => t.id !== draft.trip.id), draft.trip], tripPlaces };
    }
    case "move": {
      const { stayId, leg } = draft.move;
      const moves = data.moves.filter((m) => !(m.stayId === stayId && m.leg === leg));
      if (draft.destination === undefined) return { ...data, moves: [...moves, draft.move] };
      const destinations = data.destinations.filter((d) => d.stayId !== stayId);
      if (draft.destination) destinations.push(draft.destination);
      return { ...data, moves: [...moves, draft.move], destinations };
    }
  }
}

/** The id a draft has in clashes ("event:new" for one not saved yet). */
export function draftPartyId(draft: Draft): string {
  switch (draft.kind) {
    case "game":
      return `game:${draft.game.id}`;
    case "event":
      return `event:${draft.event.id}`;
    case "trip":
      return `trip:${draft.trip.id}`;
    case "move":
      return `travel:${draft.move.stayId}:${draft.move.leg}`;
  }
}

/**
 * The ids in clashes that are the draft's doing: its own, and for a new destination after a stay, also the travel
 * on from there (home, or to the next stay).
 */
export function draftParties(data: PlanData, draft: Draft): string[] {
  if (draft.kind !== "move" || draft.destination === undefined) return [draftPartyId(draft)];
  const { stayId } = draft.move;
  const stays = buildStays(data.games, gamePlace, data.home, data.trips.map(tripSpan));
  const next = stays[stays.findIndex((s) => s.id === stayId) + 1];
  return [draftPartyId(draft), `travel:${stayId}:back`, ...(next ? [`travel:${next.id}:in`] : [])];
}

/** The id a draft not saved yet has until it is. */
export const NEW_ID = "new";
