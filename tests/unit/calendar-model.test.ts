import { describe, expect, it } from "vitest";
import {
  buildCalendar,
  daysAnywhere,
  eachDay,
  groupByDay,
  monthGrid,
  monthRange,
  seasonEndYear,
  shiftMonth,
} from "@/features/calendar/model";
import type { Game } from "@/lib/nba/types";

const side = (id: string) => ({ team: { id, abbreviation: id, name: id, shortName: id, logo: "" } });
const game = (id: string, date: string): Game => ({
  id,
  date,
  name: "",
  state: "pre",
  statusDetail: "",
  home: side("13"),
  away: side("9"),
  broadcasts: [],
  neutralSite: false,
});

describe("calendar model", () => {
  it("puts a game on the arena's local day and removes duplicates", () => {
    // 02:00 UTC on Dec 28 is 6 PM on Dec 27 in Los Angeles.
    const g = game("1", "2026-12-28T02:00Z");
    const items = buildCalendar({
      games: [g, g],
      gameTimeZone: () => "America/Los_Angeles",
      events: [],
      seasonDates: [],
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ day: "2026-12-27", time: "18:00", kind: "game" });
  });

  it("adds the games of followed teams, once each, and her own games over them", () => {
    const mine = game("1", "2026-12-28T02:00Z");
    const theirs = game("2", "2026-12-30T02:00Z");
    const items = buildCalendar({
      games: [mine],
      // Her game is on a followed team's schedule too, and a game between two followed teams is on both.
      teamGames: [mine, theirs, theirs],
      gameTimeZone: () => "America/Los_Angeles",
      events: [],
      seasonDates: [],
    });
    expect(items.map((i) => `${i.game!.id} ${i.kind}`)).toEqual(["1 game", "2 teamGame"]);
  });

  it("spreads multi-day events over each day and sorts by day then time", () => {
    const items = buildCalendar({
      games: [game("2", "2027-01-02T03:00Z")],
      gameTimeZone: () => "America/New_York",
      events: [
        { id: "a", title: "Road trip", type: "travel", startsOn: "2027-01-01", endsOn: "2027-01-03" },
        { id: "b", title: "Coach interview", type: "interview", startsOn: "2027-01-01", startTime: "17:30" },
      ],
      seasonDates: [{ milestone: "playoffsStart", day: "2027-04-17" }],
    });
    expect(items.map((i) => `${i.day} ${i.time} ${i.kind}`)).toEqual([
      "2027-01-01 00:00 travel",
      "2027-01-01 17:30 interview",
      "2027-01-01 22:00 game",
      "2027-01-02 00:00 travel",
      "2027-01-03 00:00 travel",
      "2027-04-17 00:00 season",
    ]);
    expect(groupByDay(items).get("2027-01-01")).toHaveLength(3);
  });

  it("builds Sunday-first month grids", () => {
    const weeks = monthGrid("2027-01"); // Jan 1, 2027 is a Friday
    expect(weeks[0]).toEqual([null, null, null, null, null, "2027-01-01", "2027-01-02"]);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it("handles month and season arithmetic", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(monthRange("2027-02")).toEqual({ from: "2027-02-01", to: "2027-02-28" });
    expect(monthRange("2028-02").to).toBe("2028-02-29");
    expect(seasonEndYear("2026-12-26")).toBe(2027);
    expect(seasonEndYear("2027-06-10")).toBe(2027);
    expect(seasonEndYear("2027-09-01")).toBe(2028);
    expect(eachDay("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });
});

describe("daysAnywhere", () => {
  it("is the day before and the day itself late in the UTC day", () => {
    expect(daysAnywhere(new Date("2026-12-29T20:00:00Z"))).toEqual(["2026-12-29", "2026-12-30"]);
  });
  it("spans three days around UTC 11:00, from UTC-12 to UTC+14", () => {
    expect(daysAnywhere(new Date("2026-12-29T11:30:00Z"))).toEqual(["2026-12-28", "2026-12-29", "2026-12-30"]);
  });
});
