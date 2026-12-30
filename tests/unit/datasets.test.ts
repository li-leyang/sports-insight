import { beforeEach, describe, expect, it, vi } from "vitest";

// The stored copy, as Supabase would return it (undefined: no row; an error: the migration isn't applied).
let row: { data: unknown; fetched_at: string; attempted_at: string; error: string | null } | null = null;
let failure: { code: string; message: string } | null = null;

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/supabase/anon", () => ({
  createAnonClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: failure }) }) }),
    }),
  }),
}));

const { dataset } = await import("@/lib/datasets");

const parse = (file: unknown) => {
  const list = (file as { list?: number[] } | undefined)?.list;
  return Array.isArray(list) ? list : undefined;
};
const bundled = { fetchedAt: "2026-12-20T10:00:00.000Z", list: [1] };

beforeEach(() => {
  row = null;
  failure = null;
});

describe("dataset", () => {
  it("uses the committed file when nothing is stored", async () => {
    expect(await dataset("a", bundled, parse)).toEqual({
      data: [1],
      fetchedAt: bundled.fetchedAt,
      failed: false,
      origin: "bundled",
    });
  });

  it("uses the committed file, and logs, when reading the stored copy fails", async () => {
    failure = { code: "PGRST205", message: "Could not find the table" };
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await dataset("b", bundled, parse)).origin).toBe("bundled");
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it("uses the stored copy when it was read more recently", async () => {
    row = {
      data: { list: [2] },
      fetched_at: "2026-12-29T10:30:00+00:00",
      attempted_at: "2026-12-29T10:30:00+00:00",
      error: null,
    };
    expect(await dataset("c", bundled, parse)).toEqual({
      data: [2],
      fetchedAt: "2026-12-29T10:30:00.000Z",
      failed: false,
      origin: "stored",
    });
  });

  it("keeps a newer committed file over an older stored copy", async () => {
    row = {
      data: { list: [2] },
      fetched_at: "2026-12-01T00:00:00Z",
      attempted_at: "2026-12-01T00:00:00Z",
      error: null,
    };
    expect((await dataset("d", bundled, parse)).data).toEqual([1]);
  });

  it("says so when the latest refresh failed, and keeps the last good copy", async () => {
    row = {
      data: { list: [2] },
      fetched_at: "2026-12-27T10:30:00Z",
      attempted_at: "2026-12-29T10:30:00Z",
      error: "sync:records failed",
    };
    expect(await dataset("e", bundled, parse)).toMatchObject({ data: [2], failed: true, origin: "stored" });
  });

  it("falls back to the committed file when the stored copy has the wrong shape", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    row = {
      data: { other: true },
      fetched_at: "2026-12-29T00:00:00Z",
      attempted_at: "2026-12-29T00:00:00Z",
      error: null,
    };
    expect((await dataset("f", bundled, parse)).origin).toBe("bundled");
  });
});
