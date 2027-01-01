import { describe, expect, it } from "vitest";
import {
  buildPlan,
  conflictKey,
  findConflicts,
  newConflicts,
  placeOn,
  type PlanInput,
} from "@/features/calendar/conflicts";
import { knownCity } from "@/features/calendar/metros";
import { zonedInstant, type UserEvent } from "@/features/calendar/model";
import { draftParties, withDraft } from "@/features/calendar/plan-data";
import type { GamePlace } from "@/features/calendar/stays";
import type { Trip } from "@/features/trips/types";
import type { Game } from "@/lib/nba/types";

const place = (city: string, lat: number, lon: number, timeZone: string): GamePlace => ({ city, lat, lon, timeZone });
const LA = place("Los Angeles", 34.043, -118.267, "America/Los_Angeles");
const INGLEWOOD = place("Inglewood", 33.945, -118.341, "America/Los_Angeles");
const NEW_YORK = place("New York", 40.751, -73.993, "America/New_York");
const BROOKLYN = place("Brooklyn", 40.683, -73.975, "America/New_York");
const BOSTON = place("Boston", 42.366, -71.062, "America/New_York");
const SF = place("San Francisco", 37.768, -122.388, "America/Los_Angeles");
const SACRAMENTO = place("Sacramento", 38.58, -121.5, "America/Los_Angeles");
const PHILADELPHIA = place("Philadelphia", 39.901, -75.172, "America/New_York");
const MILWAUKEE = place("Milwaukee", 43.045, -87.917, "America/Chicago");
const CHICAGO = place("Chicago", 41.881, -87.674, "America/Chicago");
const DENVER = place("Denver", 39.749, -105.008, "America/Denver");
/** Home teams' arenas by ESPN id. */
const arenas: Record<string, GamePlace> = {
  "13": LA,
  "12": INGLEWOOD,
  "18": NEW_YORK,
  "17": BROOKLYN,
  "2": BOSTON,
  "9": SF,
  "23": SACRAMENTO,
  "20": PHILADELPHIA,
  "15": MILWAUKEE,
  "4": CHICAGO,
  "7": DENVER,
};

const side = (id: string) => ({ team: { id, abbreviation: id, name: id, shortName: id, logo: "" } });
/** A game at a local wall-clock time in the home arena's time zone. */
function game(id: string, homeId: string, day: string, time = "19:30"): Game {
  const at = zonedInstant(day, time, arenas[homeId].timeZone);
  return {
    id,
    date: new Date(at).toISOString(),
    name: "",
    state: "pre",
    statusDetail: "",
    home: side(homeId),
    away: side("99"),
    broadcasts: [],
    neutralSite: false,
  };
}

function event(id: string, startsOn: string, patch: Partial<UserEvent> = {}): UserEvent {
  return { id, title: id, type: "interview", startsOn, ...patch };
}

function trip(
  id: string,
  city: string | undefined,
  startsOn: string,
  endsOn: string,
  flights: Trip["flights"] = [],
): Trip {
  return { id, name: `${city} trip`, city, startsOn, endsOn, flights, hotels: [] };
}

function plan(input: Partial<PlanInput>) {
  return buildPlan({
    games: [],
    events: [],
    trips: [],
    home: SF,
    placeOf: (g) => arenas[g.home.team.id],
    tripPlaces: Object.fromEntries((input.trips ?? []).flatMap((t) => (t.city ? [[t.id, knownCity(t.city)!]] : []))),
    ...input,
  });
}

const kinds = (input: Partial<PlanInput>) => findConflicts(plan(input)).map((c) => c.kind);

describe("time zones", () => {
  it("reads a wall-clock time in its own zone, across daylight saving", () => {
    expect(zonedInstant("2027-01-05", "19:30", "America/Los_Angeles")).toBe(Date.parse("2027-01-06T03:30:00Z"));
    expect(zonedInstant("2027-07-05", "19:30", "America/Los_Angeles")).toBe(Date.parse("2027-07-06T02:30:00Z"));
    expect(zonedInstant("2027-01-05", "08:00", "Asia/Shanghai")).toBe(Date.parse("2027-01-05T00:00:00Z"));
    // 02:30 doesn't exist the night clocks go forward: it is 03:30, when they jump.
    expect(zonedInstant("2027-03-14", "02:30", "America/New_York")).toBe(Date.parse("2027-03-14T07:30:00Z"));
  });

  it("puts an event at its time where she is that day, or where it says it is", () => {
    const g = game("1", "13", "2027-01-05"); // 7:30 PM in Los Angeles
    // Dinner at 7 PM in Los Angeles, where she is for the game: during it.
    expect(kinds({ games: [g], events: [event("e", "2027-01-05", { type: "personal", startTime: "19:00" })] })).toEqual(
      ["sameTime"],
    );
    // 7 PM in New York is 4 PM in Los Angeles: long before the arena opens.
    expect(
      kinds({
        games: [g],
        events: [event("e", "2027-01-05", { type: "personal", startTime: "19:00", location: "New York" })],
      }),
    ).toEqual([]);
  });

  it("fits a team's practice around her game, but not another game she goes to", () => {
    const g = game("1", "13", "2027-01-05"); // 7:30 PM in Los Angeles
    // The morning shootaround, or an afternoon practice that ends before the doors open: work around the game.
    expect(kinds({ games: [g], events: [event("e", "2027-01-05", { type: "practice", startTime: "10:30" })] })).toEqual(
      [],
    );
    expect(kinds({ games: [g], events: [event("e", "2027-01-05", { type: "practice", startTime: "16:00" })] })).toEqual(
      [],
    );
    // A practice during the game itself still clashes with it.
    expect(kinds({ games: [g], events: [event("e", "2027-01-05", { type: "practice", startTime: "20:00" })] })).toEqual(
      ["sameTime"],
    );
    // A college game at 5 PM runs about three hours: into her game.
    expect(
      kinds({ games: [g], events: [event("e", "2027-01-05", { type: "other_game", startTime: "17:00" })] }),
    ).toEqual(["sameTime"]);
    expect(kinds({ games: [g], events: [event("e", "2027-01-05", { type: "other", startTime: "12:00" })] })).toEqual(
      [],
    );
  });

  it("times flights in each airport's zone", () => {
    const g = game("1", "13", "2027-01-05"); // 7:30 PM Pacific
    const flight = (departsAt: string, arrivesAt?: string) => [
      trip("t", "Los Angeles", "2027-01-05", "2027-01-06", [
        { id: "f", fromAirport: "JFK", toAirport: "LAX", departsAt, arrivesAt },
      ]),
    ];
    // Leaves New York at 6 PM Eastern (3 PM Pacific), lands 9:15 PM Pacific: still in the air at tip-off.
    const late = findConflicts(plan({ games: [g], trips: flight("2027-01-05T18:00", "2027-01-05T21:15") }));
    expect(late.map((c) => [c.kind, c.severity])).toEqual([["sameTime", "hard"]]);
    // Leaves at 8 AM Eastern, lands 11:30 AM Pacific: in time.
    expect(kinds({ games: [g], trips: flight("2027-01-05T08:00", "2027-01-05T11:30") })).toEqual([]);
  });

  it("knows where she wakes up: in a stay's city between travelling there and leaving, else at home", () => {
    const p = plan({ games: [game("1", "2", "2027-01-10")] }); // Boston, from San Francisco
    expect(p.travel.map((t) => t.day)).toEqual(["2027-01-09", "2027-01-11"]);
    expect(placeOn(p, "2027-01-09").city).toBe("San Francisco"); // leaves that day
    expect(placeOn(p, "2027-01-10").city).toBe("Boston");
    expect(placeOn(p, "2027-01-11").city).toBe("Boston"); // flies home that day
    expect(placeOn(p, "2027-01-12").city).toBe("San Francisco");
  });
});

describe("two cities", () => {
  it("refuses two covered games one day in two cities", () => {
    const conflicts = findConflicts(
      plan({ games: [game("1", "2", "2027-01-10", "13:00"), game("2", "18", "2027-01-10", "19:30")] }),
    );
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ kind: "twoCities", severity: "hard", days: ["2027-01-10"] });
    expect(conflicts[0].resolutions.map((r) => r.kind)).toEqual(["removeGame", "removeGame", "keep"]);
  });

  it("lets her cover the Lakers and the Clippers, or the Knicks and the Nets, one day: one city", () => {
    expect(kinds({ games: [game("1", "13", "2027-01-10", "12:30"), game("2", "12", "2027-01-10", "19:30")] })).toEqual(
      [],
    );
    expect(kinds({ games: [game("1", "18", "2027-01-10", "12:00"), game("2", "17", "2027-01-10", "19:30")] })).toEqual(
      [],
    );
    // But not two at once.
    const both = findConflicts(
      plan({ games: [game("1", "13", "2027-01-10"), game("2", "12", "2027-01-10", "19:00")] }),
    );
    expect(both.map((c) => [c.kind, c.severity])).toEqual([["sameTime", "hard"]]);
  });

  it("tells San Francisco and Sacramento apart", () => {
    expect(kinds({ games: [game("1", "9", "2027-01-10", "12:00"), game("2", "23", "2027-01-10", "19:00")] })).toEqual([
      "twoCities",
    ]);
  });

  it("allows games in two cities a day apart when they aren't one trip", () => {
    // Boston, then New York two nights later: she travels the day between.
    expect(kinds({ games: [game("1", "2", "2027-01-10"), game("2", "18", "2027-01-12")] })).toEqual([]);
  });
});

describe("one trip, one city", () => {
  const knicks = game("k", "18", "2027-01-10");
  const nets = game("n", "17", "2027-01-12");
  const celtics = game("c", "2", "2027-01-14");
  const nyTrip = trip("t", "New York", "2027-01-09", "2027-01-15");

  it("takes the Knicks and the Nets on one New York trip", () => {
    expect(kinds({ games: [knicks, nets], trips: [nyTrip] })).toEqual([]);
  });

  it("refuses a Boston game on the New York trip, and offers to split it with a travel day", () => {
    const conflicts = findConflicts(plan({ games: [knicks, nets, celtics], trips: [nyTrip] }));
    expect(conflicts).toHaveLength(1);
    const [c] = conflicts;
    expect(c).toMatchObject({ kind: "tripCities", severity: "hard", tripCity: "New York", outside: ["game:c"] });
    expect(c.key).toBe(conflictKey("tripCities", ["trip:t", "game:c"]));
    expect(c.resolutions).toEqual([
      { kind: "removeGame", gameId: "c" },
      // Nets on the 12th, Celtics on the 14th: the 13th is the travel day between.
      { kind: "splitTrip", tripId: "t", travelDay: "2027-01-13", city: "Boston", part: "after" },
      { kind: "setTripDates", tripId: "t", startsOn: "2027-01-09", endsOn: "2027-01-13" },
      { kind: "keep" },
    ]);
  });

  it("keeps her in New York between games five days apart on the trip, instead of flying home", () => {
    const far = game("k2", "18", "2027-01-15");
    const p = plan({ games: [knicks, far], trips: [trip("t", "New York", "2027-01-09", "2027-01-16")] });
    expect(p.stays).toHaveLength(1);
    expect(p.travel.map((t) => t.day)).toEqual(["2027-01-09", "2027-01-16"]);
    // Without the trip she goes home in between.
    expect(plan({ games: [knicks, far] }).stays).toHaveLength(2);
  });

  it("goes by the first game's city for a trip without one", () => {
    const conflicts = findConflicts(
      plan({ games: [knicks, celtics], trips: [trip("t", undefined, "2027-01-09", "2027-01-15")] }),
    );
    expect(conflicts.map((c) => [c.kind, c.tripCity])).toEqual([["tripCities", "New York"]]);
  });

  it("splitting the trip as offered resolves it", () => {
    const split = [trip("t", "New York", "2027-01-09", "2027-01-13"), trip("u", "Boston", "2027-01-13", "2027-01-15")];
    expect(kinds({ games: [knicks, nets, celtics], trips: split })).toEqual([]);
  });

  it("can be kept on purpose", () => {
    const key = conflictKey("tripCities", ["trip:t", "game:c"]);
    const [c] = findConflicts(plan({ games: [knicks, celtics], trips: [nyTrip], acks: new Set([key]) }));
    expect(c.kept).toBe(true);
  });
});

describe("where she goes after a stay", () => {
  const denver = game("1", "7", "2027-01-10");
  const toChicago = { stayId: "1", place: CHICAGO };

  it("wakes up in the city she chose until she travels on, and plans its events in its time zone", () => {
    const p = plan({ games: [denver], destinations: [toChicago] });
    expect(placeOn(p, "2027-01-11").city).toBe("Denver");
    expect(placeOn(p, "2027-01-12").city).toBe("Chicago");
    expect(placeOn(p, "2027-01-13").city).toBe("San Francisco");
    // A morning interview on the 12th, the day she flies home from Chicago: on a travel day.
    const onTheWayHome = event("e", "2027-01-12", { startTime: "10:00" });
    expect(kinds({ games: [denver], destinations: [toChicago], events: [onTheWayHome] })).toEqual(["travelDay"]);
  });

  it("finds the clashes a new destination brings, through the travel on from it", () => {
    const base = { games: [denver], events: [event("e", "2027-01-12", { startTime: "10:00" })] };
    const data = {
      ...base,
      trips: [],
      moves: [],
      destinations: [],
      acks: [],
      home: SF,
      tripPlaces: {},
    };
    const draft = {
      kind: "move" as const,
      move: { stayId: "1", leg: "out" as const, day: "2027-01-11" },
      destination: toChicago,
    };
    const parties = draftParties(data, draft);
    expect(parties).toEqual(["travel:1:out", "travel:1:back"]);
    const before = findConflicts(plan(base));
    const after = findConflicts(plan({ ...base, destinations: withDraft(data, draft).destinations }));
    expect(newConflicts(before, after, parties).map((c) => c.kind)).toEqual(["travelDay"]);
  });
});

describe("back to back", () => {
  it("flags games on consecutive days more than a three-hour drive apart, with the drive", () => {
    // Boston, then New York the next night: about 3 h 45 by car, over the limit.
    const [clash] = findConflicts(plan({ games: [game("1", "2", "2027-01-10"), game("2", "18", "2027-01-11")] }));
    expect(clash).toMatchObject({
      kind: "backToBack",
      severity: "hard",
      days: ["2027-01-10", "2027-01-11"],
      drive: { minutes: 225, estimated: false },
      resolutions: [{ kind: "removeGame", gameId: "2" }, { kind: "removeGame", gameId: "1" }, { kind: "keep" }],
    });
    expect(clash.key).toBe(conflictKey("backToBack", ["game:1", "game:2"]));
  });

  it("flags a flight's worth of distance too", () => {
    const [clash] = findConflicts(plan({ games: [game("1", "7", "2027-01-10"), game("2", "4", "2027-01-11")] }));
    expect(clash.kind).toBe("backToBack");
    expect(clash.drive!.km).toBeGreaterThan(1400);
  });

  it("allows one city, or a drive of three hours or less", () => {
    // The Knicks, then the Nets; the Lakers, then the Clippers.
    expect(kinds({ games: [game("1", "18", "2027-01-10"), game("2", "17", "2027-01-11")] })).toEqual([]);
    expect(kinds({ games: [game("1", "13", "2027-01-10"), game("2", "12", "2027-01-11")] })).toEqual([]);
    // Philadelphia to New York, Milwaukee to Chicago, San Francisco to Sacramento: under two hours.
    expect(kinds({ games: [game("1", "20", "2027-01-10"), game("2", "18", "2027-01-11")] })).toEqual([]);
    expect(kinds({ games: [game("1", "15", "2027-01-10"), game("2", "4", "2027-01-11")] })).toEqual([]);
    expect(kinds({ games: [game("1", "9", "2027-01-10"), game("2", "23", "2027-01-11")] })).toEqual([]);
  });

  it("only looks at the next day, not two days on", () => {
    expect(kinds({ games: [game("1", "7", "2027-01-10"), game("2", "4", "2027-01-12")] })).toEqual([]);
  });

  it("is new for the game that makes it, so adding that game asks first", () => {
    const before = findConflicts(plan({ games: [game("1", "2", "2027-01-10")] }));
    const after = findConflicts(plan({ games: [game("1", "2", "2027-01-10"), game("2", "18", "2027-01-11")] }));
    expect(newConflicts(before, after, "game:2").map((c) => c.kind)).toEqual(["backToBack"]);
  });
});

describe("events and travel days", () => {
  // From San Francisco to a game in Boston on Sunday: Saturday is the travel day.
  const sunday = game("1", "2", "2027-01-10");

  it("lets an interview fit around a game, but not during it", () => {
    const at = (startTime: string) => kinds({ games: [sunday], events: [event("e", "2027-01-10", { startTime })] });
    expect(at("17:30")).toEqual([]); // pregame
    expect(at("22:15")).toEqual([]); // after the final
    expect(at("20:00")).toEqual(["sameTime"]);
  });

  it("flags an event on a travel day and offers other days to travel", () => {
    const conflicts = findConflicts(
      plan({ games: [sunday], events: [event("e", "2027-01-09", { startTime: "10:00", endTime: "11:00" })] }),
    );
    expect(conflicts.map((c) => [c.kind, c.severity])).toEqual([["travelDay", "soft"]]);
    expect(conflicts[0].resolutions.filter((r) => r.kind === "moveTravel")).toEqual([
      { kind: "moveTravel", stayId: "1", leg: "in", day: "2027-01-08" },
      { kind: "moveTravel", stayId: "1", leg: "in", day: "2027-01-10" },
    ]);
  });

  it("counts an all-day event on a travel day too, but not on a game day", () => {
    expect(kinds({ games: [sunday], events: [event("e", "2027-01-09", { type: "personal" })] })).toEqual(["travelDay"]);
    expect(kinds({ games: [sunday], events: [event("e", "2027-01-10", { type: "personal" })] })).toEqual([]);
  });

  it("is resolved by moving the travel day", () => {
    const events = [event("e", "2027-01-09", { startTime: "10:00" })];
    expect(kinds({ games: [sunday], events, moves: [{ stayId: "1", leg: "in", day: "2027-01-08" }] })).toEqual([]);
    // Flying on game day, in the morning: an interview that morning clashes, one at 6 PM, once she's in, is before the game.
    const gameDay = { games: [sunday], moves: [{ stayId: "1", leg: "in" as const, day: "2027-01-10" }] };
    expect(kinds({ ...gameDay, events: [event("e", "2027-01-10", { type: "personal", startTime: "09:00" })] })).toEqual(
      ["travelDay"],
    );
    expect(kinds({ ...gameDay, events: [event("e", "2027-01-10", { startTime: "18:00" })] })).toEqual([]);
  });

  it("leaves travel to a booked flight that day", () => {
    const trips = [
      trip("t", "Boston", "2027-01-09", "2027-01-11", [
        { id: "f", fromAirport: "SFO", toAirport: "BOS", departsAt: "2027-01-09T07:00", arrivesAt: "2027-01-09T15:30" },
      ]),
    ];
    // An evening interview after landing is fine; one at noon is on the plane.
    expect(
      kinds({ games: [sunday], trips, events: [event("e", "2027-01-09", { startTime: "18:00", location: "Boston" })] }),
    ).toEqual([]);
    expect(kinds({ games: [sunday], trips, events: [event("e", "2027-01-09", { startTime: "09:00" })] })).toEqual([
      "sameTime",
    ]);
  });

  it("never clashes key dates", () => {
    expect(kinds({ games: [sunday], events: [event("e", "2027-01-09", { type: "key", startTime: "10:00" })] })).toEqual(
      [],
    );
  });

  it("names only the clashes a change brings", () => {
    const before = findConflicts(plan({ games: [sunday] }));
    const after = findConflicts(
      plan({ games: [sunday], events: [event("new", "2027-01-09", { startTime: "10:00" })] }),
    );
    expect(newConflicts(before, after, "event:new").map((c) => c.kind)).toEqual(["travelDay"]);
    expect(newConflicts(before, after, "game:1")).toEqual([]);
  });
});

describe("known cities", () => {
  it("reads the names people type for a trip's city", () => {
    expect(knownCity("Brooklyn")?.city).toBe("New York");
    expect(knownCity("纽约")?.city).toBe("New York");
    expect(knownCity("LAX")?.city).toBe("Los Angeles");
    expect(knownCity("Inglewood")?.city).toBe("Los Angeles");
    expect(knownCity("Boston, MA")?.city).toBe("Boston");
    expect(knownCity("Springfield")).toBeUndefined();
    expect(knownCity("")).toBeUndefined();
  });
});
