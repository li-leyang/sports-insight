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
