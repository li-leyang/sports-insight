import { describe, expect, it } from "vitest";
import { dayTile, destinationOf, gameView, tripDays } from "@/features/calendar/day-tile";
import { buildCalendar, type CalendarItem } from "@/features/calendar/model";
import type { Stay } from "@/features/calendar/stays";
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
    expect(destinationOf(travel("Toronto"))).toEqual({ kind: "city", name: "Toronto" });
    expect(destinationOf(travel())).toEqual({ kind: "home" });
    expect(destinationOf(holiday)).toBeUndefined();
  });

  it("marks every day of a trip, first to last", () => {
    expect([...tripDays([trip(), { startsOn: "2027-01-31", endsOn: "2027-02-01" }])]).toEqual([
      "2027-01-08",
      "2027-01-09",
      "2027-01-10",
      "2027-01-31",
      "2027-02-01",
    ]);
  });
});

describe("game view", () => {
  const at = { locale: "en" as const, timeZone: "America/Los_Angeles", day: "2027-01-02" };

  it("gives the tip-off in the reader's time zone before the game", () => {
    // 00:00 UTC on Jan 3 is 4 PM on Jan 2 in Los Angeles, 8 AM on Jan 3 in Beijing.
    expect(gameView(game("1"), undefined, at)).toMatchObject({ state: "pre", time: "4:00 PM", dayShift: 0 });
    expect(gameView(game("1"), undefined, { ...at, locale: "zh", timeZone: "Asia/Shanghai" })).toMatchObject({
      time: "08:00",
      dayShift: 1,
    });
    expect(gameView(game("1"), undefined, at)).toMatchObject({ away: {}, home: {} });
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
