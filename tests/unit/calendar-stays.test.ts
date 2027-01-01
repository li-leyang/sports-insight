import { describe, expect, it } from "vitest";
import keyDatesFile from "../../data/nba-key-dates.json";
import { curatedKeyDates } from "@/features/calendar/key-dates";
import { buildCalendar } from "@/features/calendar/model";
import { gamePlace } from "@/features/calendar/places";
import {
  addDays,
  buildStays,
  daysBetween,
  distanceKm,
  legOf,
  routesOf,
  stopsOf,
  travelDays,
  roadDays,
  type GamePlace,
  type TravelDay,
  type TravelDestination,
} from "@/features/calendar/stays";
import type { Game } from "@/lib/nba/types";

const side = (id: string, name = id, shortName = id) => ({
  team: { id, abbreviation: id, name, shortName, logo: "" },
});
/** A game at 7:30 PM Pacific (03:30 UTC the next day) unless the hour is given. */
const game = (id: string, day: string, homeId = "13", utcHour = "03:30"): Game => ({
  id,
  date: `${addDays(day, 1)}T${utcHour}Z`,
  name: "",
  state: "pre",
  statusDetail: "",
  home: side(homeId),
  away: side("9"),
  broadcasts: [],
  neutralSite: false,
});

const LA: GamePlace = { city: "Los Angeles", lat: 34.043, lon: -118.267, timeZone: "America/Los_Angeles" };
const INGLEWOOD: GamePlace = { city: "Inglewood", lat: 33.945, lon: -118.343, timeZone: "America/Los_Angeles" };
const SF: GamePlace = { city: "San Francisco", lat: 37.768, lon: -122.388, timeZone: "America/Los_Angeles" };
const DENVER: GamePlace = { city: "Denver", lat: 39.749, lon: -105.008, timeZone: "America/Denver" };
const CHICAGO: GamePlace = { city: "Chicago", lat: 41.881, lon: -87.674, timeZone: "America/Chicago" };
const BOSTON: GamePlace = { city: "Boston", lat: 42.366, lon: -71.062, timeZone: "America/New_York" };
const placeById: Record<string, GamePlace> = {
  "13": LA,
  "12": INGLEWOOD,
  "9": SF,
  "7": DENVER,
  "4": CHICAGO,
  "2": BOSTON,
};
const placeOf = (g: Game) => placeById[g.home.team.id];

describe("dates", () => {
  it("adds days across months and counts days between", () => {
    expect(addDays("2027-01-31", 1)).toBe("2027-02-01");
    expect(addDays("2027-03-01", -2)).toBe("2027-02-27");
    expect(daysBetween("2027-01-30", "2027-02-02")).toBe(3);
  });

  it("measures arena distances", () => {
    expect(distanceKm(LA, INGLEWOOD)).toBeGreaterThan(10);
    expect(distanceKm(LA, INGLEWOOD)).toBeLessThan(20);
    expect(distanceKm(LA, SF)).toBeGreaterThan(500);
  });
});

describe("stays", () => {
  it("puts back-to-back games in one city into one stay, with weather from 2 days before to the day after", () => {
    const stays = buildStays([game("1", "2027-01-05"), game("2", "2027-01-07", "12")], placeOf);
    expect(stays).toHaveLength(1);
    expect(stays[0]).toMatchObject({
      firstDay: "2027-01-05",
      lastDay: "2027-01-07",
      gameDays: ["2027-01-05", "2027-01-07"],
      weatherFrom: "2027-01-03",
      weatherTo: "2027-01-08",
    });
  });

  it("splits games in one city that are far apart, and games in different cities", () => {
    const far = buildStays([game("1", "2027-01-05"), game("2", "2027-01-20")], placeOf);
    expect(far.map((s) => s.firstDay)).toEqual(["2027-01-05", "2027-01-20"]);
    const twoCities = buildStays([game("1", "2027-01-05"), game("2", "2027-01-06", "9")], placeOf);
    expect(twoCities.map((s) => s.place.city)).toEqual(["Los Angeles", "San Francisco"]);
  });

  it("sorts games, drops duplicates and skips games without a place", () => {
    const stays = buildStays(
      [game("2", "2027-01-07"), game("1", "2027-01-05"), game("1", "2027-01-05"), game("3", "2027-01-06", "99")],
      placeOf,
    );
    expect(stays).toHaveLength(1);
    expect(stays[0].games.map((g) => g.id)).toEqual(["1", "2"]);
  });

  it("uses the arena's local day: a 7:30 PM Pacific tip-off is on that Pacific day", () => {
    expect(buildStays([game("1", "2027-01-05")], placeOf)[0].firstDay).toBe("2027-01-05");
  });
});

describe("travel days", () => {
  it("travels in the day before a stay and out the day after it", () => {
    const stays = buildStays([game("1", "2027-01-05"), game("2", "2027-01-07")], placeOf);
    const days = travelDays(stays);
    expect(days.map((d) => [d.day, d.from?.id, d.to?.id])).toEqual([
      ["2027-01-04", undefined, "1"],
      ["2027-01-08", "1", undefined],
    ]);
  });

  it("joins the trip out of one city and into the next when there is one day between", () => {
    const stays = buildStays([game("1", "2027-01-05"), game("2", "2027-01-07", "9")], placeOf);
    expect(travelDays(stays).map((d) => [d.day, d.from?.place.city, d.to?.place.city])).toEqual([
      ["2027-01-04", undefined, "Los Angeles"],
      ["2027-01-06", "Los Angeles", "San Francisco"],
      ["2027-01-08", "San Francisco", undefined],
    ]);
  });

  it("travels on game day when the next city's game is the very next day", () => {
    const stays = buildStays([game("1", "2027-01-05"), game("2", "2027-01-06", "9")], placeOf);
    expect(travelDays(stays)[1]).toMatchObject({ day: "2027-01-06", from: { id: "1" }, to: { id: "2" } });
  });

  it("goes home in between when stays are further apart", () => {
    const stays = buildStays([game("1", "2027-01-05"), game("2", "2027-01-09", "9")], placeOf);
    expect(travelDays(stays).map((d) => d.day)).toEqual(["2027-01-04", "2027-01-06", "2027-01-08", "2027-01-10"]);
  });

  it("puts travel days on the calendar before that day's game", () => {
    const stays = buildStays([game("1", "2027-01-05"), game("2", "2027-01-06", "9")], placeOf);
    const items = buildCalendar({
      games: stays.flatMap((s) => s.games),
      gameTimeZone: () => "America/Los_Angeles",
      events: [],
      travel: travelDays(stays),
      seasonDates: [],
    });
    expect(items.filter((i) => i.day === "2027-01-06").map((i) => i.kind)).toEqual(["travel", "game"]);
  });
});

describe("home city", () => {
  const SF_HOME = { lat: 37.775, lon: -122.419 };
  const withHome = (games: Game[]) => buildStays(games, placeOf, SF_HOME);

  it("needs no travel for a home game and shows only game-day weather", () => {
    const [stay] = withHome([game("1", "2027-01-05", "9")]);
    expect(stay).toMatchObject({ atHome: true, weatherFrom: "2027-01-05", weatherTo: "2027-01-05" });
    expect(travelDays([stay])).toEqual([]);
  });

  it("keeps home games apart, even a few days apart", () => {
    expect(withHome([game("1", "2027-01-05", "9"), game("2", "2027-01-07", "9")])).toHaveLength(2);
  });

  it("never travels through home: an away trip on each side of a home game stays two trips", () => {
    const stays = withHome([game("1", "2027-01-05"), game("2", "2027-01-06", "9"), game("3", "2027-01-07", "12")]);
    expect(travelDays(stays).map((d) => [d.day, d.from?.id, d.to?.id])).toEqual([
      ["2027-01-04", undefined, "1"],
      ["2027-01-06", "1", undefined],
      ["2027-01-07", undefined, "3"],
      ["2027-01-08", "3", undefined],
    ]);
  });

  it("flies on game day when there is a home game the day before", () => {
    const stays = withHome([game("1", "2027-01-05", "9"), game("2", "2027-01-06")]);
    expect(travelDays(stays)[0]).toMatchObject({ day: "2027-01-06", to: { id: "2" } });
  });
});

describe("where she goes after a stay", () => {
  const SF_HOME = { lat: 37.775, lon: -122.419 };
  const staysOf = (games: Game[]) => buildStays(games, placeOf, SF_HOME);
  const toChicago: TravelDestination = { stayId: "1", place: CHICAGO };
  /** Each travel day as [day, leg, from, to], home as "home". */
  const legs = (travel: TravelDay[]) =>
    travel.map((t) => {
      const { leg } = legOf(t);
      return [t.day, leg, (t.from?.place ?? t.fromCity)?.city ?? "home", (t.to?.place ?? t.toCity)?.city ?? "home"];
    });

  it("flies on to another city instead of home, and home from there the day after", () => {
    const travel = travelDays(staysOf([game("1", "2027-01-05", "7")]), [], [toChicago]);
    expect(legs(travel)).toEqual([
      ["2027-01-04", "in", "home", "Denver"],
      ["2027-01-06", "out", "Denver", "Chicago"],
      ["2027-01-07", "back", "Chicago", "home"],
    ]);
    expect(legOf(travel[2])).toEqual({ stayId: "1", leg: "back" });
  });

  it("goes on from there to her next stay, which sets off from the new city", () => {
    const travel = travelDays(staysOf([game("1", "2027-01-05", "7"), game("2", "2027-01-09", "2")]), [], [toChicago]);
    expect(legs(travel)).toEqual([
      ["2027-01-04", "in", "home", "Denver"],
      ["2027-01-06", "out", "Denver", "Chicago"],
      ["2027-01-08", "in", "Chicago", "Boston"],
      ["2027-01-10", "out", "Boston", "home"],
    ]);
    expect(travel[2]).toMatchObject({ stopOf: "1", to: { id: "2" } });
  });

  it("needs no travel to a next stay in that city: she is already there", () => {
    const travel = travelDays(staysOf([game("1", "2027-01-05", "7"), game("2", "2027-01-09", "4")]), [], [toChicago]);
    expect(legs(travel)).toEqual([
      ["2027-01-04", "in", "home", "Denver"],
      ["2027-01-06", "out", "Denver", "Chicago"],
      ["2027-01-10", "out", "Chicago", "home"],
    ]);
    expect(travel[1].into?.id).toBe("2");
  });

  it("goes home in between when the next stay is more than a week away", () => {
    const travel = travelDays(staysOf([game("1", "2027-01-05", "7"), game("2", "2027-01-20", "2")]), [], [toChicago]);
    expect(legs(travel)).toEqual([
      ["2027-01-04", "in", "home", "Denver"],
      ["2027-01-06", "out", "Denver", "Chicago"],
      ["2027-01-07", "back", "Chicago", "home"],
      ["2027-01-19", "in", "home", "Boston"],
      ["2027-01-21", "out", "Boston", "home"],
    ]);
  });

  it("moves the day home like any travel day, and follows a moved day there", () => {
    const stays = staysOf([game("1", "2027-01-05", "7")]);
    const later = travelDays(stays, [{ stayId: "1", leg: "back", day: "2027-01-09" }], [toChicago]);
    expect(later[2]).toMatchObject({ day: "2027-01-09", planned: "2027-01-07", fromCity: CHICAGO });
    const outLater = travelDays(stays, [{ stayId: "1", leg: "out", day: "2027-01-07" }], [toChicago]);
    expect(legs(outLater).slice(1)).toEqual([
      ["2027-01-07", "out", "Denver", "Chicago"],
      ["2027-01-08", "back", "Chicago", "home"],
    ]);
    // Without a travel day out, there is nowhere to go on to.
    const none = travelDays(stays, [{ stayId: "1", leg: "out", day: null }], [toChicago]);
    expect(legs(none)).toEqual([["2027-01-04", "in", "home", "Denver"]]);
  });

  it("leaves the other stays' travel as it was", () => {
    const games = [game("1", "2027-01-05", "7"), game("2", "2027-01-09", "2")];
    const mine = travelDays(staysOf(games), [], [{ stayId: "2", place: CHICAGO }]);
    expect(legs(mine).slice(0, 3)).toEqual(legs(travelDays(staysOf(games))).slice(0, 3));
  });

  it("is away from home while she's there, and the route runs home to home", () => {
    const stays = staysOf([game("1", "2027-01-05", "7"), game("2", "2027-01-09", "2")]);
    const travel = travelDays(stays, [], [toChicago]);
    expect(stopsOf(travel)).toEqual([{ stayId: "1", place: CHICAGO, from: "2027-01-06", to: "2027-01-08" }]);
    expect([...roadDays(stays, travel)].sort()).toEqual([
      "2027-01-04",
      "2027-01-05",
      "2027-01-06",
      "2027-01-07",
      "2027-01-08",
      "2027-01-09",
      "2027-01-10",
    ]);
    expect(routesOf(travel).map((r) => r.map((t) => t.day))).toEqual([
      ["2027-01-04", "2027-01-06", "2027-01-08", "2027-01-10"],
    ]);
    // Home in between: two routes.
    const apart = travelDays(stays, [], []);
    expect(routesOf(apart).map((r) => r.length)).toEqual([2, 2]);
  });
});

describe("road days", () => {
  const SF_HOME = { lat: 37.775, lon: -122.419 };
  const work = (games: Game[]) => {
    const stays = buildStays(games, placeOf, SF_HOME);
    return [...roadDays(stays, travelDays(stays))].sort();
  };

  it("covers the whole trip, from the day she leaves to the day she is back", () => {
    expect(work([game("1", "2027-01-05"), game("2", "2027-01-08")])).toEqual([
      "2027-01-04",
      "2027-01-05",
      "2027-01-06",
      "2027-01-07",
      "2027-01-08",
      "2027-01-09",
    ]);
  });

  it("runs straight through a trip from one city to the next", () => {
    const stays = buildStays([game("1", "2027-01-05"), game("2", "2027-01-07", "9")], placeOf);
    expect([...roadDays(stays, travelDays(stays))].sort()).toEqual([
      "2027-01-04",
      "2027-01-05",
      "2027-01-06",
      "2027-01-07",
      "2027-01-08",
    ]);
  });

  it("leaves out home games", () => {
    expect(work([game("1", "2027-01-05", "9"), game("2", "2027-01-08", "9")])).toEqual([]);
  });
});

describe("game places", () => {
  it("uses the home arena, or the venue for neutral-site games", () => {
    const home = game("1", "2027-01-05", "13");
    home.venue = { name: "Crypto.com Arena", city: "Los Angeles" };
    expect(gamePlace(home)).toMatchObject({ city: "Los Angeles", timeZone: "America/Los_Angeles" });
    const paris: Game = {
      ...game("2", "2027-01-14"),
      neutralSite: true,
      venue: { name: "Accor Arena", city: "Paris", location: { lat: 48.838, lon: 2.378, timeZone: "Europe/Paris" } },
    };
    expect(gamePlace(paris)).toEqual({ city: "Paris", lat: 48.838, lon: 2.378, timeZone: "Europe/Paris" });
  });
});

describe("key dates", () => {
  it("lists the 2026-27 trade deadline and All-Star Weekend, and none for uncurated seasons", () => {
    const dates = curatedKeyDates(2027)!;
    expect(dates.find((d) => d.id === "trade-deadline")).toMatchObject({ start: "2027-02-11" });
    expect(dates.find((d) => d.id === "all-star")).toMatchObject({ start: "2027-02-19", end: "2027-02-21" });
    expect(curatedKeyDates(2040)).toBeUndefined();
  });

  it("has valid, unique, in-season dates with both languages", () => {
    for (const [season, dates] of Object.entries(keyDatesFile)) {
      if (season.startsWith("$")) continue;
      const list = dates as { id: string; start: string; end?: string; en: string; zh: string }[];
      expect(new Set(list.map((d) => d.id)).size, season).toBe(list.length);
      for (const d of list) {
        expect(d.start, d.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        if (d.end) expect(d.end > d.start, d.id).toBe(true);
        expect(d.start >= `${Number(season) - 1}-08-01` && d.start < `${season}-08-01`, d.id).toBe(true);
        expect(d.en && d.zh, d.id).toBeTruthy();
        expect(`${d.en}${d.zh}`, d.id).not.toContain("—");
      }
    }
  });

  it("spreads multi-day key dates over each day", () => {
    const items = buildCalendar({
      games: [],
      gameTimeZone: () => "UTC",
      events: [],
      keyDates: curatedKeyDates(2027),
      seasonDates: [],
    });
    expect(items.filter((i) => i.keyDate?.id === "all-star").map((i) => i.day)).toEqual([
      "2027-02-19",
      "2027-02-20",
      "2027-02-21",
    ]);
  });
});
