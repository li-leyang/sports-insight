import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/env", () => ({ getSupabaseEnv: () => undefined }));

describe("reading box scores page by page", () => {
  const timeout = { data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } };

  it("reads every page, retrying one that fails", async () => {
    const { readAll } = await import("@/features/boxscores/store");
    const rows = Array.from({ length: 5 }, (_, i) => i);
    let failures = 1;
    const page = vi.fn(async (from: number, to: number) => {
      if (from === 2 && failures-- > 0) return timeout;
      return { data: rows.slice(from, to + 1), error: null };
    });
    expect(await readAll(page, 2)).toEqual(rows);
    // Pages 0-1, 2-3 (failed, then again) and 4.
    expect(page).toHaveBeenCalledTimes(4);
  });

  it("reads the pages after the first together once the first gives the count", async () => {
    const { readAll } = await import("@/features/boxscores/store");
    const rows = Array.from({ length: 9 }, (_, i) => i);
    let inFlight = 0;
    let most = 0;
    const page = vi.fn(async (from: number, to: number) => {
      inFlight++;
      most = Math.max(most, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight--;
      return { data: rows.slice(from, to + 1), error: null, count: rows.length };
    });
    expect(await readAll(page, 2)).toEqual(rows);
    // The first page, then 2-3, 4-5 and 6-7 at once, then 8.
    expect(page).toHaveBeenCalledTimes(5);
    expect(most).toBe(3);
  });

  it("keeps reading when rows are added after the count", async () => {
    const { readAll } = await import("@/features/boxscores/store");
    const rows = Array.from({ length: 5 }, (_, i) => i);
    // Says 4 rows, but a fifth has been saved by the time the later pages are read.
    const page = vi.fn(async (from: number, to: number) => ({ data: rows.slice(from, to + 1), error: null, count: 4 }));
    expect(await readAll(page, 2)).toEqual(rows);
  });

  it("throws rather than return part of a season when a page keeps failing", async () => {
    const { readAll } = await import("@/features/boxscores/store");
    const page = vi.fn(async (from: number) => (from === 0 ? { data: [1, 2], error: null } : timeout));
    await expect(readAll(page, 2)).rejects.toThrow("Reading box scores failed");
    expect(page).toHaveBeenCalledTimes(4);
  });
});

describe("bringing a season up to date", () => {
  it("redoes what was worked out from the box scores once the missing games are fetched, once per name", async () => {
    vi.resetModules();
    const later: (() => Promise<unknown>)[] = [];
    vi.doMock("next/server", () => ({ after: (task: () => Promise<unknown>) => later.push(task) }));
    vi.doMock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, revalidateTag: () => {} }));
    // A store that saves whatever it's given and has nothing saved yet.
    vi.stubEnv("BOX_SCORE_TOKEN", "test");
    vi.doMock("@/lib/supabase/env", () => ({ getSupabaseEnv: () => ({ url: "http://db.test", key: "k" }) }));
    const query: Record<string, unknown> = {};
    for (const step of ["select", "eq", "order", "range", "in", "limit"]) query[step] = () => query;
    query.then = (done: (page: unknown) => void) => done({ data: [], error: null, count: 0 });
    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ from: () => query, rpc: async () => ({ error: null }) }),
    }));
    vi.doMock("@/lib/espn/client", () => ({
      getTeams: async () => [{ id: "1" }],
      getFinishedGames: async () => [{ id: "g1", date: "2026-12-28T00:00Z" }],
      getBoxScore: async (id: string) => ({
        gameId: id,
        date: "2026-12-28T00:00Z",
        season: 2027,
        seasonType: 2,
        teams: [],
      }),
    }));
    const { syncSeason } = await import("@/features/boxscores/store");
    const league = vi.fn(async () => undefined);
    const records = vi.fn(async () => undefined);
    await syncSeason(2027, 2, true, { name: "league", run: league });
    // The same page again while the game is being fetched: no second fetch, and its redo isn't added twice.
    await syncSeason(2027, 2, true, { name: "league", run: league });
    await syncSeason(2027, 2, true, { name: "records", run: records });
    expect(later).toHaveLength(1);
    expect(league).not.toHaveBeenCalled();
    await later[0]();
    expect(league).toHaveBeenCalledTimes(1);
    expect(records).toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
  });
});
