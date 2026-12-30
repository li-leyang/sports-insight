import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  bestPrep,
  groupByMonth,
  isAhead,
  matchesQuery,
  monthIn,
  OUTDATED_AFTER_MS,
  pickFocus,
  prepState,
  searchText,
  type PrepStamp,
} from "@/features/prep/tab-model";

const NOW = Date.parse("2026-12-29T20:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const prep = (id: string, status: PrepStamp["status"], age: number): PrepStamp => ({
  id,
  status,
  createdAt: ago(age),
});

describe("where a game's prep stands", () => {
  it("reads none, writing, ready, outdated and incomplete", () => {
    expect(prepState([], NOW)).toBe("none");
    expect(prepState([prep("a", "running", 60_000)], NOW)).toBe("writing");
    expect(prepState([prep("a", "done", 3_600_000)], NOW)).toBe("ready");
    expect(prepState([prep("a", "done", OUTDATED_AFTER_MS + 1)], NOW)).toBe("outdated");
    expect(prepState([prep("a", "failed", 60_000), prep("b", "partial", 120_000)], NOW)).toBe("incomplete");
  });

  it("judges by the newest finished prep, not a failed run after it", () => {
    expect(prepState([prep("a", "failed", 60_000), prep("b", "done", 3_600_000)], NOW)).toBe("ready");
    expect(bestPrep([prep("a", "failed", 60_000), prep("b", "done", 3_600_000)])?.id).toBe("b");
    expect(bestPrep([prep("a", "partial", 60_000)])?.id).toBe("a");
  });
});

describe("the game the tab centers on", () => {
  const game = (id: string, hoursFromNow: number, state: "pre" | "in" | "post" = "pre") => ({
    id,
    state,
    date: new Date(NOW + hoursFromNow * 3_600_000).toISOString(),
  });
  const mine = [game("1", -30, "post"), game("2", 5), game("3", 50)];
  const league = [game("9", 2)];

  it("is her next covered game, else the league's, else none", () => {
    expect(pickFocus(undefined, mine, league, NOW)).toEqual({ game: mine[1], source: "covered" });
    expect(pickFocus(undefined, [], league, NOW)).toEqual({ game: league[0], source: "league" });
    expect(pickFocus(undefined, [], [], NOW)).toBeUndefined();
  });

  it("is the game asked for while it is ahead", () => {
    expect(pickFocus(mine[2], mine, league, NOW)).toEqual({ game: mine[2], source: "asked" });
    // Her own next game, asked for, still reads as her next game.
    expect(pickFocus(mine[1], mine, league, NOW)).toEqual({ game: mine[1], source: "covered" });
    // A finished one is not: the tab falls back to her next game.
    expect(pickFocus(mine[0], mine, league, NOW)).toEqual({ game: mine[1], source: "covered" });
  });

  it("keeps a game on while it is played, and lets one go once it is final or long past", () => {
    expect(isAhead(game("4", -1, "in"), NOW)).toBe(true);
    expect(isAhead(game("4", -1, "post"), NOW)).toBe(false);
    expect(isAhead(game("4", -5, "pre"), NOW)).toBe(false);
  });
});

describe("the archive", () => {
  it("groups by month in her time zone, newest first", () => {
    const items = [
      { date: "2026-11-30T03:00:00Z", id: "a" }, // Nov 29 evening in Los Angeles
      { date: "2026-12-20T03:00:00Z", id: "b" },
      { date: "2026-12-01T09:00:00Z", id: "c" },
    ];
    const groups = groupByMonth(items, "America/Los_Angeles");
    expect(groups.map((g) => [g.month, g.items.map((i) => i.id)])).toEqual([
      ["2026-12", ["b", "c"]],
      ["2026-11", ["a"]],
    ]);
    expect(monthIn("2026-12-01T03:00:00Z", "Asia/Shanghai")).toBe("2026-12");
    expect(monthIn("2026-12-01T03:00:00Z", "America/Los_Angeles")).toBe("2026-11");
  });

  it("searches team names in either language, every word somewhere", () => {
    const keys = ["Los Angeles Lakers", "LAL", "洛杉矶湖人", "湖人", "Golden State Warriors", "勇士"]
      .map(searchText)
      .join(" | ");
    expect(matchesQuery(keys, "lakers")).toBe(true);
    expect(matchesQuery(keys, "  Lakers  warriors ")).toBe(true);
    expect(matchesQuery(keys, "湖人")).toBe(true);
    expect(matchesQuery(keys, "celtics")).toBe(false);
    expect(matchesQuery(keys, "")).toBe(true);
  });

  it("is never cleaned up: no migration or job deletes preps", () => {
    const dir = "supabase/migrations";
    for (const file of readdirSync(dir)) {
      const sql = readFileSync(`${dir}/${file}`, "utf8");
      expect(sql, file).not.toMatch(/delete\s+from\s+(public\.)?pregame_preps\b/i);
      expect(sql, file).not.toMatch(/cron\.schedule\([^)]*pregame_preps/i);
    }
  });
});
