import { describe, expect, it } from "vitest";
import { dayMarks, dayTile, destinationOf, gameView, tripSpan } from "@/features/calendar/day-tile";
import { buildCalendar, type CalendarItem } from "@/features/calendar/model";
import { buildStays, travelDays, type GamePlace, type Stay } from "@/features/calendar/stays";
import type { ScoreRow } from "@/features/today/scoreboard";
import type { Trip } from "@/features/trips/types";
import type { Game } from "@/lib/nba/types";

const side = (id: string, score?: number, winner?: boolean) => ({
  team: { id, abbreviation: id, name: id, shortName: id, logo: "" },
  score,
  winner,
});
const game = (id: string, patch: Partial<Game> = {}): Game => ({
  id,
  date: "2027-01-03T00:00:00Z",
  name: "",
  state: "pre",
  statusDetail: "",
  home: side("13"),
  away: side("9"),
  broadcasts: [],
  neutralSite: false,
  ...patch,
});
const stay = (city: string): Stay => ({
  id: city,
  place: { city, lat: 0, lon: 0, timeZone: "America/New_York" },
  atHome: false,
  games: [],
  gameDays: [],
  firstDay: "2027-01-03",
  lastDay: "2027-01-03",
  weatherFrom: "2027-01-01",
  weatherTo: "2027-01-04",
});
const trip = (patch: Partial<Trip> = {}): Trip => ({
  id: "t",
  name: "Phoenix trip",
  city: "Phoenix",
  startsOn: "2027-01-08",
  endsOn: "2027-01-10",
  flights: [
    { id: "back", fromAirport: "PHX", toAirport: "SFO", departsAt: "2027-01-10T18:00" },
    { id: "out", fromAirport: "SFO", toAirport: "PHX", departsAt: "2027-01-08T10:00" },
  ],
  hotels: [],
  ...patch,
});

const item = (key: string, patch: Partial<CalendarItem>): CalendarItem => ({
  key,
  kind: "personal",
  day: "2027-01-03",
  time: "00:00",
  ...patch,
});
const covered = (id: string, time = "19:00") => item(`game-${id}`, { kind: "game", time, game: game(id) });
const teamGame = (id: string, time = "18:00") => item(`team-${id}`, { kind: "teamGame", time, game: game(id) });
const travel = (to?: string) =>
  item(`travel-${to}`, { kind: "travel", travel: { day: "2027-01-03", to: to ? stay(to) : undefined } });
const holiday = item("h", { kind: "holiday" });

describe("day tile", () => {
  it("lets one game fill the day, and lists a day without games or travel", () => {
    expect(dayTile([covered("1"), holiday])).toMatchObject({ layout: "game", others: [holiday] });
    expect(dayTile([holiday]).layout).toBe("plain");
    expect(dayTile([]).layout).toBe("plain");
  });

  it("puts her own games before the team schedules', then by tip-off", () => {
    const tile = dayTile([teamGame("a", "17:00"), covered("b", "20:00"), teamGame("c", "16:00")]);
    expect(tile.layout).toBe("games");
    expect(tile.games.map((g) => g.game!.id)).toEqual(["b", "c", "a"]);
  });

  it("shows a travel day with a plane, and a game on a travel day as both", () => {
    expect(dayTile([travel("Toronto")]).layout).toBe("travel");
    const both = dayTile([travel("Toronto"), covered("1"), teamGame("2")]);
    expect(both.layout).toBe("gameTravel");
    expect(both.travel?.key).toBe("travel-Toronto");
    expect(both.games).toHaveLength(2);
  });

  it("speaks for the day with a booked flight over a planned travel day, and counts the other", () => {
    const [flight] = buildCalendar({
      games: [],
      gameTimeZone: () => "UTC",
      events: [],
      seasonDates: [],
      trips: [trip({ flights: [{ id: "f", toAirport: "YYZ", departsAt: "2027-01-03T08:00" }] })],
    });
    const planned = travel("Toronto");
    const tile = dayTile([planned, flight]);
    expect(tile.travel).toBe(flight);
    expect(tile.others).toEqual([planned]);
  });

  it("counts travel events as travel days", () => {
    const event = item("e", {
      kind: "travel",
      event: { id: "e", title: "Fly to Denver", type: "travel", startsOn: "2027-01-03", location: "Denver" },
    });
    expect(dayTile([event]).layout).toBe("travel");
    expect(destinationOf(event)).toEqual({ kind: "city", name: "Denver" });
  });
});

describe("trips on the calendar", () => {
  const items = buildCalendar({ games: [], gameTimeZone: () => "UTC", events: [], seasonDates: [], trips: [trip()] });

  it("makes each flight a travel day on its day, the first to the trip's city and the last home", () => {
    expect(items.map((i) => [i.day, i.time, i.kind, i.flight?.leg])).toEqual([
      ["2027-01-08", "10:00", "travel", "out"],
      ["2027-01-10", "18:00", "travel", "home"],
    ]);
    expect(destinationOf(items[0])).toEqual({ kind: "city", name: "Phoenix" });
    expect(destinationOf(items[1])).toEqual({ kind: "home" });
  });

  it("names the airport for flights in between, and for a trip without a city", () => {
    const three = buildCalendar({
      games: [],
      gameTimeZone: () => "UTC",
      events: [],
      seasonDates: [],
      trips: [
        trip({
          city: undefined,
          flights: [
            { id: "1", toAirport: "PHX", departsAt: "2027-01-08T10:00" },
            { id: "2", toAirport: "DEN", departsAt: "2027-01-09T10:00" },
            { id: "3", toAirport: "SFO", departsAt: "2027-01-10T10:00" },
          ],
        }),
      ],
    });
    expect(three.map(destinationOf)).toEqual([
      { kind: "airport", code: "PHX" },
      { kind: "airport", code: "DEN" },
      { kind: "home" },
    ]);
  });

  it("takes a planned travel day to the stay's city, or home when leaving the last one", () => {
    expect(destinationOf(travel("Toronto"))).toMatchObject({ kind: "city", name: "Toronto" });
    expect(destinationOf(travel())).toEqual({ kind: "home" });
    expect(destinationOf(holiday)).toBeUndefined();
  });

  it("ends a trip on its last flight, not on later days it was booked for", () => {
    expect(tripSpan(trip())).toEqual({ startsOn: "2027-01-08", endsOn: "2027-01-10" });
    // Home a day early: the days after the flight home are home days.
    expect(tripSpan(trip({ endsOn: "2027-01-12" }))).toEqual({ startsOn: "2027-01-08", endsOn: "2027-01-10" });
    // Booked one way so far: it doesn't run on to its end date.
    const oneWay = trip({
      startsOn: "2026-12-30",
      endsOn: "2027-01-02",
      flights: [{ id: "out", fromAirport: "SFO", toAirport: "BOS", departsAt: "2026-12-30T08:05" }],
    });
    expect(tripSpan(oneWay)).toEqual({
      startsOn: "2026-12-30",
      endsOn: "2026-12-30",
    });
    // No flights: the trip's own dates.
    expect(tripSpan(trip({ flights: [] }))).toEqual({ startsOn: "2027-01-08", endsOn: "2027-01-10" });
  });
});

describe("trip days", () => {
  // Her home is San Francisco; her games are in Boston, Phoenix, or at home.
  const SF = { lat: 37.775, lon: -122.419 };
  const places: Record<string, GamePlace> = {
    boston: { city: "Boston", lat: 42.366, lon: -71.062, timeZone: "UTC" },
    phoenix: { city: "Phoenix", lat: 33.446, lon: -112.071, timeZone: "UTC" },
    home: { city: "San Francisco", lat: 37.768, lon: -122.388, timeZone: "UTC" },
  };
  const at = (id: string, day: string, place: string) => ({ ...game(id, { date: `${day}T19:00:00Z` }), place });
  const marks = (games: ReturnType<typeof at>[], trips: Parameters<typeof tripSpan>[0][] = []) => {
    const stays = buildStays(games, (g) => places[(g as ReturnType<typeof at>).place], SF);
    const travel = travelDays(stays);
    const items = buildCalendar({ games, gameTimeZone: () => "UTC", events: [], seasonDates: [], travel });
    const { working, away } = dayMarks({ stays, travel, trips: trips.map(tripSpan), items });
    return { working: [...working].sort(), away: [...away].sort() };
  };

  it("runs from the day she leaves to the day she flies home, the days between included", () => {
    const { working, away } = marks([at("1", "2027-01-05", "boston"), at("2", "2027-01-08", "boston")]);
    expect(working).toEqual(["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09"]);
    expect(away).toEqual(working);
  });

  it("ends on the flight home: the home days after it are not trip days", () => {
    const { working } = marks([at("1", "2027-01-05", "boston"), at("2", "2027-01-20", "phoenix")]);
    expect(working).toEqual(["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-19", "2027-01-20", "2027-01-21"]);
  });

  it("makes overlapping trips one span, and a one-way booking no longer than its flight", () => {
    // Her games Dec 31 to Jan 2 in Boston (home Jan 3), and a trip booked to Boston for Dec 30 to Jan 5 with only
    // the flight out: one span, Dec 30 to Jan 3, and Jan 4 and 5 are home days.
    const oneWay = {
      startsOn: "2026-12-30",
      endsOn: "2027-01-05",
      flights: [{ id: "f", departsAt: "2026-12-30T08:05" }],
    };
    const { working } = marks([at("1", "2026-12-31", "boston"), at("2", "2027-01-02", "boston")], [oneWay]);
    expect(working).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
  });

  it("takes the trip color for a home game, which is not a trip day", () => {
    const { working, away } = marks([at("1", "2027-01-05", "home")]);
    expect(working).toEqual(["2027-01-05"]);
    expect(away).toEqual([]);
  });

  it("counts a booked trip's days, flights or not, through its flight home", () => {
    const { working, away } = marks([], [trip({ endsOn: "2027-01-12" })]);
    expect(working).toEqual(["2027-01-08", "2027-01-09", "2027-01-10"]);
    expect(away).toEqual(working);
  });
});

describe("game view", () => {
  const at = "en" as const;

  it("shows nothing but the teams before tip-off", () => {
    expect(gameView(game("1"), undefined, "en")).toEqual({ state: "pre", away: {}, home: {} });
  });

  it("gives the score and the quarter and clock while on, from ESPN's status", () => {
    const live = game("1", { state: "in", period: 3, clock: "5:21", away: side("9", 56), home: side("13", 60) });
    expect(gameView(live, undefined, at)).toMatchObject({
      state: "in",
      period: "Q3",
      clock: "5:21",
      away: { score: 56 },
      home: { score: 60 },
    });
  });

  it("takes the latest scoreboard check over the schedule", () => {
    const row: ScoreRow = {
      id: "1",
      state: "in",
      start: "2027-01-03T00:00:00Z",
      status: "Halftime",
      sides: [
        { role: "away", id: "9", name: "", href: "", score: 50 },
        { role: "home", id: "13", name: "", href: "", score: 48 },
      ],
    };
    expect(gameView(game("1"), row, at)).toMatchObject({
      state: "in",
      period: "Halftime",
      clock: undefined,
      away: { score: 50 },
      home: { score: 48 },
    });
  });

  it("marks the winner once it's over, from ESPN or else the scores", () => {
    const final = game("1", { state: "post", away: side("9", 101, false), home: side("13", 99, true) });
    expect(gameView(final, undefined, at)).toMatchObject({ away: { winner: false }, home: { winner: true } });
    const unsaid = game("1", { state: "post", away: side("9", 101), home: side("13", 99) });
    expect(gameView(unsaid, undefined, at)).toMatchObject({
      away: { score: 101, winner: true },
      home: { score: 99, winner: false },
    });
  });
});
