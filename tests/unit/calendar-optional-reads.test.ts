import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Game } from "@/lib/nba/types";

/**
 * The calendar's loader when a table for her changes isn't in the database yet (a migration not run, as with
 * 0031's travel_destinations once): the calendar still loads, with her games and the travel days they call for,
 * and says her changes couldn't be read; her games and events still fail loudly. The pages themselves, with the
 * table really missing, are tested in tests/e2e/missing-table.spec.ts.
 */

type Answer = { data: unknown; error: { code: string; message: string } | null };

/** What each table answers, set by each test. */
let answers: Record<string, Answer> = {};

/** A stand-in for the Supabase client: any chain of filters on a table answers that table's answer. */
function fakeClient() {
  return {
    from(table: string) {
      const answer = answers[table] ?? { data: [], error: null };
      const chain: Record<string, unknown> = {};
      for (const method of ["select", "lte", "gte", "or", "order", "eq", "in"]) chain[method] = () => chain;
      chain.then = (resolve: (a: Answer) => unknown, reject: (e: unknown) => unknown) =>
        Promise.resolve(answer).then(resolve, reject);
      return chain;
    },
  };
}

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fakeClient() }));

const side = (id: string) => ({ team: { id, abbreviation: id, name: id, shortName: id, logo: "" } });
/** An away game in Denver (the Nuggets are ESPN team 7), so she travels there and back. */
const denver: Game = {
  id: "401800001",
  date: "2027-01-10T02:00:00Z",
  name: "",
  state: "pre",
  statusDetail: "",
  home: side("7"),
  away: side("9"),
  broadcasts: [],
  neutralSite: false,
};

vi.mock("@/features/calendar/my-games", () => ({
  getMyGames: async () => [denver],
  getMyGameRefs: async () => [{ gameId: denver.id, teamId: "7" }],
}));

const { getCalendar } = await import("@/features/calendar/api");
const { loadPlanData } = await import("@/features/calendar/plan");

const home = { name: "San Francisco", lat: 37.77493, lon: -122.41942 };
const missingTable = (table: string): Answer => ({
  data: null,
  error: { code: "PGRST205", message: `Could not find the table 'public.${table}' in the schema cache` },
});

describe("the calendar with a table for her changes missing", () => {
  let logged: unknown[][];
  beforeEach(() => {
    answers = {};
    logged = [];
    vi.spyOn(console, "error").mockImplementation((...args) => void logged.push(args));
  });
  afterEach(() => vi.restoreAllMocks());

  it("loads her games and their travel days, says her changes couldn't be read, and logs why", async () => {
    answers.travel_destinations = missingTable("travel_destinations");
    const calendar = await getCalendar("2027-01-01", "2027-01-31", { home, withPlan: true });
    expect(calendar.changesFailed).toBe(true);
    expect(calendar.items.some((i) => i.key === `game-${denver.id}`)).toBe(true);
    expect(calendar.items.filter((i) => i.kind === "travel").length).toBeGreaterThan(0);
    expect(calendar.plan?.destinations).toEqual([]);
    expect(logged).toHaveLength(1);
    expect(String(logged[0][0])).toMatch(/travel_destinations failed: its table isn't in the database/);
  });

  it("does the same without the plan (Today, the bell's weather alerts), and for Postgres's 42P01", async () => {
    answers.travel_day_moves = {
      data: null,
      error: { code: "42P01", message: 'relation "public.travel_day_moves" does not exist' },
    };
    const calendar = await getCalendar("2027-01-01", "2027-01-31", { home });
    expect(calendar.changesFailed).toBe(true);
    expect(calendar.items.some((i) => i.key === `game-${denver.id}`)).toBe(true);
    expect(String(logged[0][0])).toMatch(/travel_day_moves/);
  });

  it("says nothing when every read works", async () => {
    const calendar = await getCalendar("2027-01-01", "2027-01-31", { home, withPlan: true });
    expect(calendar.changesFailed).toBe(false);
    expect(logged).toEqual([]);
  });

  it("still fails when her events can't be read: they are core", async () => {
    answers.events = { data: null, error: { code: "PGRST205", message: "Could not find the table 'public.events'" } };
    await expect(getCalendar("2027-01-01", "2027-01-31", { home })).rejects.toThrow(/Could not load events/);
  });

  it("lets the checks before a save run on what her games call for, as they only warn", async () => {
    answers.calendar_conflict_acks = { data: null, error: { code: "57014", message: "statement timeout" } };
    const { plan, changesFailed } = await loadPlanData("2027-01-01", "2027-01-31", { home, trips: [] });
    expect(changesFailed).toBe(true);
    expect(plan.acks).toEqual([]);
    expect(plan.games).toEqual([denver]);
    expect(String(logged[0][0])).toMatch(/calendar_conflict_acks failed/);
  });
});
