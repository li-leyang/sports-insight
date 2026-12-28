import { describe, expect, it } from "vitest";
import { gamesOnDay, liveStatus, scoreboardDays } from "@/features/games/status";
import type { Game } from "@/lib/nba/types";

describe("live status", () => {
  const at = (period: number, clock: string, statusDetail = "") => ({ period, clock, statusDetail });

  it("names the quarter and clock in each language", () => {
    expect(liveStatus(at(3, "5:21"), "zh")).toBe("第3节 5:21");
    expect(liveStatus(at(3, "5:21"), "en")).toBe("Q3 5:21");
    expect(liveStatus(at(4, "24.3"), "en")).toBe("Q4 24.3");
  });

  it("says when a quarter is over, and halftime", () => {
    expect(liveStatus(at(1, "0.0", "End of 1st Quarter"), "zh")).toBe("第1节结束");
    expect(liveStatus(at(1, "0.0"), "en")).toBe("End of Q1");
    expect(liveStatus(at(2, "0.0", "Halftime"), "zh")).toBe("中场休息");
    expect(liveStatus(at(2, "0.0", "Halftime"), "en")).toBe("Halftime");
  });

  it("counts overtimes", () => {
    expect(liveStatus(at(5, "2:10"), "zh")).toBe("加时 2:10");
    expect(liveStatus(at(5, "2:10"), "en")).toBe("OT 2:10");
    expect(liveStatus(at(6, "0:45"), "zh")).toBe("第2个加时 0:45");
    expect(liveStatus(at(6, "0:45"), "en")).toBe("2OT 0:45");
  });

  it("falls back to ESPN's words without a period", () => {
    expect(liveStatus({ statusDetail: "Delayed" }, "en")).toBe("Delayed");
  });
});

describe("the reader's day", () => {
  it("reads one ESPN day in the US and two in Beijing", () => {
    expect(scoreboardDays("2026-12-28", "America/Los_Angeles")).toEqual(["20261228", "20261229"]);
    expect(scoreboardDays("2026-12-28", "America/New_York")).toEqual(["20261228"]);
    expect(scoreboardDays("2026-12-28", "Asia/Shanghai")).toEqual(["20261227", "20261228"]);
  });

  it("keeps the games that tip off on the reader's day, once each, in order", () => {
    const g = (id: string, date: string) => ({ id, date }) as Game;
    // 7:30 PM Eastern on Dec 27 is 8:30 AM on Dec 28 in Beijing; 7:30 PM on Dec 28 is the 29th there.
    const games = [
      g("b", "2026-12-28T00:30Z"),
      g("a", "2026-12-27T20:30Z"),
      g("c", "2026-12-29T00:30Z"),
      g("b", "2026-12-28T00:30Z"),
    ];
    expect(gamesOnDay(games, "2026-12-28", "Asia/Shanghai").map((x) => x.id)).toEqual(["a", "b"]);
    expect(gamesOnDay(games, "2026-12-27", "America/New_York").map((x) => x.id)).toEqual(["a", "b"]);
  });
});
