import { describe, expect, it } from "vitest";
import { canRefreshManually, isStale, MANUAL_GAP_MS, STALE_MS } from "@/features/brief/freshness";

const NOW = new Date("2026-12-28T20:00:00Z").getTime();
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe("isStale", () => {
  it("is stale after five minutes, or with nothing read yet", () => {
    expect(isStale(ago(STALE_MS - 1000), NOW)).toBe(false);
    expect(isStale(ago(STALE_MS + 1000), NOW)).toBe(true);
    expect(isStale(undefined, NOW)).toBe(true);
    expect(isStale("not a date", NOW)).toBe(true);
  });
});

describe("canRefreshManually", () => {
  it("lets the button refresh once a minute", () => {
    expect(canRefreshManually(0, NOW)).toBe(true);
    expect(canRefreshManually(NOW - MANUAL_GAP_MS + 1, NOW)).toBe(false);
    expect(canRefreshManually(NOW - MANUAL_GAP_MS, NOW)).toBe(true);
  });
});
