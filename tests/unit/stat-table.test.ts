import { describe, expect, it } from "vitest";
import {
  applyFilters,
  pageLinks,
  pageOf,
  rankChanges,
  ranks,
  readState,
  sortRows,
  type TableColumn,
  type TableRow,
  writeState,
} from "@/features/stats/table";

const columns: TableColumn[] = [
  { key: "pts", format: "decimal", better: "high", group: "box", shown: true },
  { key: "tov", format: "decimal", better: "low", group: "box", shown: true },
  { key: "tsPct", format: "percent", better: "high", group: "shooting" },
];
const defaults = { sort: "pts", filters: [{ key: "pts", op: "gte" as const, value: 5 }] };

const row = (id: string, teamId: string, values: (number | null)[], weekAgo?: (number | null)[]): TableRow => ({
  id,
  name: id,
  href: `/en/players/${id}`,
  teamId,
  values,
  weekAgo,
});
const rows = [
  row("a", "13", [30, 3, 60], [25, 3, 58]),
  row("b", "2", [25, 2, null], [28, 2, 50]),
  row("c", "13", [10, 1, 55]),
  row("d", "7", [4, 0.5, 70]),
];

describe("stat table state in the URL", () => {
  it("falls back to defaults and best-first order", () => {
    expect(readState(new URLSearchParams(""), columns, defaults)).toEqual({
      sort: "pts",
      dir: "desc",
      teams: [],
      filters: defaults.filters,
      cols: ["pts", "tov"],
      size: 20,
      page: 1,
    });
    expect(readState(new URLSearchParams("sort=tov"), columns, defaults).dir).toBe("asc");
  });

  it("reads teams and filters, ignoring what doesn't make sense", () => {
    const state = readState(
      new URLSearchParams("teams=13,2,x&f=pts.gte.20,tsPct.lte.55_5,nope.gte.1,pts.eq.3&cols=tsPct,nope,pts"),
      columns,
      defaults,
    );
    expect(state.teams).toEqual(["13", "2"]);
    expect(state.filters).toEqual([
      { key: "pts", op: "gte", value: 20 },
      { key: "tsPct", op: "lte", value: 55.5 },
    ]);
    // Picked columns come back in table order, without unknown ones; none known means the defaults.
    expect(state.cols).toEqual(["pts", "tsPct"]);
    expect(readState(new URLSearchParams("cols=advanced"), columns, defaults).cols).toEqual(["pts", "tov"]);
    // An empty list is "none", and survives a round trip through the URL.
    expect(readState(new URLSearchParams("cols="), columns, defaults).cols).toEqual([]);
    const none = writeState(
      new URLSearchParams(""),
      { ...readState(new URLSearchParams(""), columns, defaults), cols: [] },
      columns,
      defaults,
    );
    expect(none.toString()).toBe("cols=");
    expect(readState(none, columns, defaults).cols).toEqual([]);
    // An empty f means "no filters", not "the defaults".
    expect(readState(new URLSearchParams("f="), columns, defaults).filters).toEqual([]);
  });

  it("writes only what differs from the defaults and keeps other parameters", () => {
    const base = new URLSearchParams("view=players&last=5");
    const state = readState(base, columns, defaults);
    expect(writeState(base, state, columns, defaults).toString()).toBe("view=players&last=5");
    const changed = writeState(
      base,
      { ...state, teams: ["13"], filters: [], sort: "tov", dir: "asc", cols: ["tsPct", "pts"] },
      columns,
      defaults,
    );
    expect(changed.toString()).toBe("view=players&last=5&sort=tov&teams=13&f=&cols=pts%2CtsPct");
    expect(readState(changed, columns, defaults)).toMatchObject({
      sort: "tov",
      dir: "asc",
      teams: ["13"],
      filters: [],
      cols: ["pts", "tsPct"],
    });
  });
});

describe("stat table rows", () => {
  it("filters by team and numbers; a missing value never passes a number filter", () => {
    const state = { teams: ["13", "2"], filters: [{ key: "pts", op: "gte" as const, value: 20 }] };
    expect(applyFilters(rows, columns, state).map((r) => r.id)).toEqual(["a", "b"]);
    const ts = { teams: [], filters: [{ key: "tsPct", op: "gte" as const, value: 0 }] };
    expect(applyFilters(rows, columns, ts).map((r) => r.id)).toEqual(["a", "c", "d"]);
  });

  it("sorts either way with missing values last", () => {
    expect(sortRows(rows, columns, "tsPct", "desc").map((r) => r.id)).toEqual(["d", "a", "c", "b"]);
    expect(sortRows(rows, columns, "tsPct", "asc").map((r) => r.id)).toEqual(["c", "a", "d", "b"]);
  });

  it("ranks best first, with ties sharing a rank, and tracks moves since a week ago", () => {
    expect([...ranks(rows, columns[1], 1)]).toEqual([
      ["a", 4],
      ["b", 3],
      ["c", 2],
      ["d", 1],
    ]);
    const tied = [row("x", "1", [20.04, 0, 0]), row("y", "1", [19.96, 0, 0]), row("z", "1", [10, 0, 0])];
    expect(ranks(tied, columns[0], 0).get("y")).toBe(1);
    // a was 2nd a week ago (25 < 28) and is 1st now; b went the other way; c and d have no history.
    expect([...rankChanges(rows, columns[0], 0)]).toEqual([
      ["a", 1],
      ["b", -1],
    ]);
  });
});

describe("stat table pages", () => {
  const items = Array.from({ length: 45 }, (_, i) => i + 1);

  it("slices a page and clamps the page number", () => {
    expect(pageOf(items, 20, 2)).toMatchObject({ page: 2, pages: 3, start: 20 });
    expect(pageOf(items, 20, 2).rows).toEqual(items.slice(20, 40));
    expect(pageOf(items, 20, 9)).toMatchObject({ page: 3, start: 40 });
    expect(pageOf(items, 20, 3).rows).toHaveLength(5);
    expect(pageOf(items, 0, 4)).toMatchObject({ page: 1, pages: 1, start: 0, rows: items });
    expect(pageOf([], 20, 1)).toMatchObject({ page: 1, pages: 1, rows: [] });
  });

  it("offers the ends and the neighbours, with gaps for the rest", () => {
    expect(pageLinks(1, 1)).toEqual([1]);
    expect(pageLinks(1, 5)).toEqual([1, 2, "gap", 5]);
    expect(pageLinks(5, 26)).toEqual([1, "gap", 4, 5, 6, "gap", 26]);
    // A single hidden page shows as itself, not as a gap.
    expect(pageLinks(4, 26)).toEqual([1, 2, 3, 4, 5, "gap", 26]);
    expect(pageLinks(26, 26)).toEqual([1, "gap", 25, 26]);
  });

  it("keeps the page and size in the URL, leaving out the defaults", () => {
    const columns = [{ key: "pts", format: "decimal" as const, better: "high" as const, group: "box" as const }];
    const defaults = { sort: "pts", filters: [] };
    const state = readState(new URLSearchParams("size=50&page=3"), columns, defaults);
    expect([state.size, state.page]).toEqual([50, 3]);
    expect(readState(new URLSearchParams("size=7&page=-1"), columns, defaults)).toMatchObject({ size: 20, page: 1 });
    expect(readState(new URLSearchParams("size=0"), columns, defaults).size).toBe(0);
    expect(writeState(new URLSearchParams(""), { ...state, size: 20, page: 1 }, columns, defaults).toString()).toBe("");
  });
});
