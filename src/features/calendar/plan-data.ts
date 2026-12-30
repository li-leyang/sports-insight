/**
 * Her plans as the server loads them and the calendar receives them (plain data), and the Plan the conflict
 * checks run on. The same on both sides, so what the calendar shows is what the server enforces.
 */
import type { Trip } from "@/features/trips/types";
import type { Game } from "@/lib/nba/types";
import { buildPlan, type Plan } from "./conflicts";
import type { UserEvent } from "./model";
import { gamePlace } from "./places";
import type { GamePlace, TravelMove } from "./stays";

export interface PlanData {
  /** Every game she covers. */
  games: Game[];
  /** Her events around the days shown. */
  events: UserEvent[];
  trips: Trip[];
  moves: TravelMove[];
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
  | { kind: "move"; move: TravelMove };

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
      return { ...data, moves: [...moves, draft.move] };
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

/** The id a draft not saved yet has until it is. */
export const NEW_ID = "new";
