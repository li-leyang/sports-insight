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

  it("throws rather than return part of a season when a page keeps failing", async () => {
    const { readAll } = await import("@/features/boxscores/store");
    const page = vi.fn(async (from: number) => (from === 0 ? { data: [1, 2], error: null } : timeout));
    await expect(readAll(page, 2)).rejects.toThrow("Reading box scores failed");
    expect(page).toHaveBeenCalledTimes(4);
  });
});
