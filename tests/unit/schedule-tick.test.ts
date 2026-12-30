import { describe, expect, it, vi } from "vitest";
import { BUDGET_MS, MEDIA_EVERY_MS, tickJobs } from "@/features/schedule/tick";

const at = (iso: string) => new Date(iso);
const minutesBefore = (d: Date, m: number) => new Date(d.getTime() - m * 60_000);

describe("tickJobs", () => {
  it("syncs Gmail, reads the news, works out the live windows, dispatches the workflows and finishes ended interviews every tick", () => {
    for (const iso of [
      "2026-12-29T10:00:00Z",
      "2026-12-29T10:16:00Z",
      "2026-12-29T10:44:59Z",
      "2026-12-29T10:59:00Z",
    ]) {
      const now = at(iso);
      expect(tickJobs(now, minutesBefore(now, 5)).slice(0, 5)).toEqual([
        "gmail",
        "news",
        "live",
        "dispatch",
        "postgame",
      ]);
    }
  });

  it("warms the cache on every other quarter hour", () => {
    const recent = (now: Date) => minutesBefore(now, 5);
    const warms = (iso: string) => tickJobs(at(iso), recent(at(iso))).includes("warm");
    expect(warms("2026-12-29T10:00:00Z")).toBe(true);
    expect(warms("2026-12-29T10:14:59Z")).toBe(true);
    expect(warms("2026-12-29T10:15:00Z")).toBe(false);
    expect(warms("2026-12-29T10:29:59Z")).toBe(false);
    expect(warms("2026-12-29T10:30:00Z")).toBe(true);
    expect(warms("2026-12-29T10:45:00Z")).toBe(false);
  });

  it("runs the media job once its last success is 50 minutes old, whatever the minute", () => {
    const now = at("2026-12-29T10:37:00Z");
    expect(tickJobs(now, minutesBefore(now, 49))).not.toContain("media");
    expect(tickJobs(now, minutesBefore(now, 50))).toContain("media");
    expect(tickJobs(now, minutesBefore(now, 300))).toContain("media");
  });

  it("runs the media job when it never succeeded, or that is unknown", () => {
    expect(tickJobs(at("2026-12-29T10:20:00Z"), undefined)).toContain("media");
  });

  it("runs the media job about hourly however late or early ticks land", () => {
    // Ticks every 15 minutes, each anywhere in its quarter hour, for a day: a run every 60 to 75 minutes.
    let last: Date | undefined;
    const gaps: number[] = [];
    for (let q = 0; q < 96; q++) {
      const now = new Date(Date.UTC(2026, 11, 29) + q * 15 * 60_000 + ((q * 7919) % 900) * 1000);
      if (tickJobs(now, last).includes("media")) {
        if (last) gaps.push((now.getTime() - last.getTime()) / 60_000);
        last = now;
      }
    }
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(MEDIA_EVERY_MS / 60_000);
    expect(Math.max(...gaps)).toBeLessThan(90);
    expect(gaps.length).toBeGreaterThanOrEqual(18);
  });

  it("keeps the slowest job well inside a Hobby function's 300 seconds", () => {
    expect(Math.max(...Object.values(BUDGET_MS))).toBeLessThanOrEqual(150_000);
  });
});

describe("runTick", () => {
  it("runs every due job even when one throws, and reports each", async () => {
    vi.resetModules();
    vi.stubEnv("GITHUB_DISPATCH_TOKEN", "");
    vi.doMock("@/features/brief/store", () => ({
      briefWriter: () => ({}),
      lastSuccessAt: async () => undefined,
    }));
    vi.doMock("@/features/brief/ingest", () => ({
      runJob: async (job: string) => {
        if (job === "news") throw new Error("ESPN is down");
        return { job, ran: true, ok: true, sources: {} };
      },
    }));
    vi.doMock("@/features/travel-import/gmail/sync", () => ({
      gmailSetup: () => ({}),
      syncAll: async () => ({ accounts: 2, failed: 0 }),
    }));
    vi.doMock("@/features/schedule/live", () => ({
      updateLiveWindows: async () => ({ games: 1, fresh: 1, windows: 1 }),
    }));
    vi.doMock("@/features/postgame/auto-done", () => ({
      finishEndedInterviews: async () => ({ ok: true, detail: { open: 1, finished: 1, failed: [] } }),
    }));
    vi.doMock("@/features/schedule/warm", () => ({
      warmCaches: async () => ({ ok: true, warmed: 3, failed: [], ms: 1 }),
    }));
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { runTick } = await import("@/features/schedule/run");
    const result = await runTick(at("2026-12-29T10:05:00Z"));
    expect(result.ok).toBe(false);
    expect(Object.keys(result.jobs).sort()).toEqual(["dispatch", "gmail", "live", "media", "news", "postgame", "warm"]);
    expect(result.jobs.news).toMatchObject({ ok: false, detail: "Error: ESPN is down" });
    expect(result.jobs.gmail?.ok).toBe(true);
    expect(result.jobs.media?.ok).toBe(true);
    expect(result.jobs.warm?.ok).toBe(true);
    expect(result.jobs.live).toMatchObject({ ok: true, detail: { windows: 1 } });
    expect(result.jobs.dispatch).toMatchObject({ ok: true, detail: { skipped: "GITHUB_DISPATCH_TOKEN is not set" } });
    expect(result.jobs.postgame?.ok).toBe(true);
    vi.unstubAllEnvs();
  });
});
