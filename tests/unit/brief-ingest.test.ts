import { describe, expect, it, vi } from "vitest";
import { SOURCE_GAP_MS, step } from "@/features/brief/ingest";
import type { SourceRun } from "@/features/brief/store";

const NOW = new Date("2026-12-28T20:00:00Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

describe("step", () => {
  it("does not read a source read moments ago, and keeps what that read said", async () => {
    const last: Record<string, SourceRun> = { hoopsrumors: { at: ago(60_000), ok: true, count: 12, etag: '"x"' } };
    const sources: Record<string, SourceRun> = {};
    const read = vi.fn();
    expect(await step("hoopsrumors", last, sources, NOW, read)).toBeUndefined();
    expect(read).not.toHaveBeenCalled();
    expect(sources.hoopsrumors).toEqual({ ...last.hoopsrumors, skipped: true });
  });

  it("reads it again after the gap, with what the last read said (its ETag)", async () => {
    const prev: SourceRun = { at: ago(SOURCE_GAP_MS + 1), ok: true, count: 12, etag: '"x"' };
    const sources: Record<string, SourceRun> = {};
    const read = vi.fn(async () => ({ value: "feed", count: 3, etag: '"y"' }));
    expect(await step("hoopsrumors", { hoopsrumors: prev }, sources, NOW, read)).toBe("feed");
    expect(read).toHaveBeenCalledWith(prev);
    expect(sources.hoopsrumors).toEqual({
      at: NOW.toISOString(),
      ok: true,
      count: 3,
      etag: '"y"',
      lastModified: undefined,
    });
  });

  it("tries a source that failed last time right away", async () => {
    const read = vi.fn(async () => ({ value: 1, count: 1 }));
    await step("cbs", { cbs: { at: ago(1000), ok: false, error: "503" } }, {}, NOW, read);
    expect(read).toHaveBeenCalled();
  });

  it("records a failure and goes on", async () => {
    const sources: Record<string, SourceRun> = {};
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const value = await step("espn", {}, sources, NOW, async () => {
      throw new Error("ESPN request failed (500)");
    });
    spy.mockRestore();
    expect(value).toBeUndefined();
    expect(sources.espn).toEqual({ at: NOW.toISOString(), ok: false, error: "ESPN request failed (500)" });
  });

  it("reads an always source however recent", async () => {
    const read = vi.fn(async () => ({ value: 1, count: 1 }));
    await step("trending", { trending: { at: ago(1000), ok: true } }, {}, NOW, read, true);
    expect(read).toHaveBeenCalled();
  });
});
