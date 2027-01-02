import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/env", () => ({ getSupabaseEnv: () => undefined }));

describe("reading box scores page by page", () => {
  const timeout = { data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } };
  const ids = (n: number) => Array.from({ length: n }, (_, i) => ({ game_id: `40181${String(i).padStart(4, "0")}` }));
  /** The rows after a game id, as Postgres pages them by `game_id > after order by game_id limit size`. */
  const after = <T extends { game_id: string }>(rows: T[], last: string | undefined, size: number) =>
    rows.filter((r) => last === undefined || r.game_id > last).slice(0, size);

  it("starts each page after the last one's final game id, never at an offset", async () => {
    const { readAll } = await import("@/features/boxscores/store");
    const rows = ids(5);
    const page = vi.fn(async (last: string | undefined, size: number) => ({
      data: after(rows, last, size),
      error: null,
    }));
    expect(await readAll(page, 2)).toEqual(rows);
    expect(page.mock.calls).toEqual([
      [undefined, 2],
      [rows[1].game_id, 2],
      [rows[3].game_id, 2],
    ]);
  });

  it("asks once more when the last page is full, and stops at an empty one", async () => {
    const { readAll } = await import("@/features/boxscores/store");
    const rows = ids(4);
    const page = vi.fn(async (last: string | undefined, size: number) => ({
      data: after(rows, last, size),
      error: null,
    }));
    expect(await readAll(page, 2)).toEqual(rows);
    expect(page).toHaveBeenCalledTimes(3);
  });

  it("retries a page that fails", async () => {
    const { readAll } = await import("@/features/boxscores/store");
    const rows = ids(5);
    let failures = 1;
    const page = vi.fn(async (last: string | undefined, size: number) => {
      if (last === rows[1].game_id && failures-- > 0) return timeout;
      return { data: after(rows, last, size), error: null };
    });
    expect(await readAll(page, 2)).toEqual(rows);
    // The first page, the second (failed, then again) and the third.
    expect(page).toHaveBeenCalledTimes(4);
  });

  it("throws rather than return part of a season when a page keeps failing", async () => {
    const { readAll } = await import("@/features/boxscores/store");
    const rows = ids(2);
    const page = vi.fn(async (last: string | undefined) =>
      last === undefined ? { data: rows, error: null } : timeout,
    );
    await expect(readAll(page, 2)).rejects.toThrow("Reading box scores failed");
    expect(page).toHaveBeenCalledTimes(4);
  });
});

describe("reading a season's box scores", () => {
  /** A database of box scores that records each request's filters and paging. */
  async function store(games: { game_id: string; played_at: string }[]) {
    vi.resetModules();
    vi.doMock("@/lib/supabase/env", () => ({ getSupabaseEnv: () => ({ url: "http://db.test", key: "k" }) }));
    const requests: Record<string, unknown>[] = [];
    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({
        from: () => {
          const request: Record<string, unknown> = {};
          const query = {
            select: (columns: string) => ((request.select = columns), query),
            eq: (column: string, value: unknown) => ((request[column] = value), query),
            gt: (column: string, value: string) => ((request.after = value), query),
            order: (column: string) => ((request.order = column), query),
            limit: (n: number) => ((request.limit = n), query),
            range: () => {
              throw new Error("pages by offset");
            },
            then: (done: (page: unknown) => void) => {
              requests.push(request);
              const after = request.after as string | undefined;
              const rows = games
                .filter((g) => after === undefined || g.game_id > after)
                .slice(0, request.limit as number)
                .map((g) => ({ ...g, season: 2027, season_type: 2, teams: [] }));
              // Answered a moment later, as a real request is.
              setTimeout(() => done({ data: rows, error: null }), 1);
            },
          };
          return query;
        },
      }),
    }));
    return { requests, ...(await import("@/features/boxscores/store")) };
  }

  it("pages by game id and lists the games newest first, ties in game id order", async () => {
    const games = Array.from({ length: 450 }, (_, i) => ({
      game_id: `4018${String(i).padStart(5, "0")}`,
      // Two games at each tip-off time, older ids first.
      played_at: new Date(Date.UTC(2026, 9, 21) + Math.floor(i / 2) * 3_600_000).toISOString(),
    }));
    const { requests, seasonGames } = await store(games);
    const read = await seasonGames(2027, 2);
    expect(read.map((g) => g.gameId)).toEqual(
      [...games]
        .sort((a, b) => b.played_at.localeCompare(a.played_at) || a.game_id.localeCompare(b.game_id))
        .map((g) => g.game_id),
    );
    expect(requests.map((r) => r.after)).toEqual([undefined, games[199].game_id, games[399].game_id]);
    for (const r of requests) expect(r).toMatchObject({ season: 2027, season_type: 2, order: "game_id", limit: 200 });
  });

  it("reads a season once for everyone asking at the same time, each with their own list", async () => {
    const games = [
      { game_id: "401810001", played_at: "2026-10-21T23:30:00Z" },
      { game_id: "401810002", played_at: "2026-10-22T23:30:00Z" },
    ];
    const { requests, seasonGames } = await store(games);
    // A prep: the league's numbers over the season, the last 5 and the last 10 games, and the records, at once.
    const lists = await Promise.all([1, 2, 3, 4].map(() => seasonGames(2027, 2)));
    expect(requests).toHaveLength(1);
    expect(lists[0].map((g) => g.gameId)).toEqual(["401810002", "401810001"]);
    lists[0].reverse();
    expect(lists[1].map((g) => g.gameId)).toEqual(["401810002", "401810001"]);
    // Done: the next one reads again, to see games saved since.
    await seasonGames(2027, 2);
    expect(requests).toHaveLength(2);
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
    for (const step of ["select", "eq", "gt", "order", "in", "limit"]) query[step] = () => query;
    query.then = (done: (page: unknown) => void) => done({ data: [], error: null });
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

  it("never fetches and saves the same games again when the redo reads a status from before they were saved", async () => {
    vi.resetModules();
    const later: (() => Promise<unknown>)[] = [];
    vi.doMock("next/server", () => ({ after: (task: () => Promise<unknown>) => later.push(task) }));
    vi.doMock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, revalidateTag: () => {} }));
    vi.stubEnv("BOX_SCORE_TOKEN", "test");
    vi.doMock("@/lib/supabase/env", () => ({ getSupabaseEnv: () => ({ url: "http://db.test", key: "k" }) }));
    // The status never sees the saves, as a cached one doesn't within the request that made them.
    const query: Record<string, unknown> = {};
    for (const step of ["select", "eq", "gt", "order", "in", "limit"]) query[step] = () => query;
    query.then = (done: (page: unknown) => void) => done({ data: [], error: null });
    const saves: string[][] = [];
    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({
        from: () => query,
        rpc: async (_: string, args: { games: { game_id: string }[] }) => {
          saves.push(args.games.map((g) => g.game_id));
          return { error: null };
        },
      }),
    }));
    const getBoxScore = vi.fn(async (id: string) => ({
      gameId: id,
      date: "2026-12-28T00:00Z",
      season: 2027,
      seasonType: 2,
      teams: [],
    }));
    vi.doMock("@/lib/espn/client", () => ({
      getTeams: async () => [{ id: "1" }],
      getFinishedGames: async () => [
        { id: "g1", date: "2026-12-28T00:00Z" },
        { id: "g2", date: "2026-12-29T00:00Z" },
      ],
      getBoxScore,
    }));
    const { syncSeason } = await import("@/features/boxscores/store");
    const stamps: string[] = [];
    // What the records do: work the numbers out again, which brings the season up to date again.
    const redo = { name: "records", run: async () => stamps.push((await syncSeason(2027, 2, true, redo)).stamp) };
    const first = await syncSeason(2027, 2, true, redo);
    expect(first.stamp).toBe("0:0");
    expect(later).toHaveLength(1);
    await later[0]();
    expect(saves).toEqual([["g2", "g1"]]);
    // The redo counted both games as saved, so it keys a cache entry of its own, and fetched nothing again.
    expect(stamps).toEqual(["2:0"]);
    expect(later).toHaveLength(1);
    expect(getBoxScore).toHaveBeenCalledTimes(2);
    vi.unstubAllEnvs();
  });
});
