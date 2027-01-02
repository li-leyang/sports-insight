import { describe, expect, it } from "vitest";
import { pageKind, pagesByKind } from "@/features/pwa/offline-pages";
import { savedAtLabel } from "@/features/pwa/offline-time";

describe("the offline card's groups", () => {
  it.each([
    ["/zh", "today"],
    ["/zh/prep", "prep"],
    ["/zh/prep?game=401", "prep"],
    ["/en/prep?prep=abc", "prep"],
    ["/zh/postgame", "postgame"],
    ["/zh/games/401/postgame", "postgame"],
    ["/zh/games/401", "game"],
    ["/zh/teams/13", "teams"],
    ["/zh/players/3112335", "players"],
    ["/zh/calendar", undefined],
  ])("%s is %s", (key, kind) => {
    expect(pageKind(key)).toBe(kind);
  });

  it("counts each group's kept pages, in the card's order", () => {
    const pages = [
      { key: "/zh", saved: true },
      { key: "/zh/players/1", saved: true },
      { key: "/zh/players/2", saved: false },
      { key: "/zh/prep", saved: true },
      { key: "/zh/prep?game=1", saved: true },
      { key: "/zh/teams/1", saved: true },
      { key: "/zh/teams/2", saved: true },
    ];
    expect(pagesByKind(pages)).toEqual([
      { kind: "prep", saved: 2, total: 2 },
      { kind: "teams", saved: 2, total: 2 },
      { kind: "players", saved: 1, total: 2 },
      { kind: "today", saved: 1, total: 1 },
    ]);
  });
});

describe("when a page was saved", () => {
  const at = new Date("2027-01-02T06:05:00Z");

  it("is the time alone on the same day", () => {
    expect(savedAtLabel(at, new Date("2027-01-02T10:00:00Z"), "zh", "Asia/Shanghai")).toBe("14:05");
    expect(savedAtLabel(at, new Date("2027-01-02T10:00:00Z"), "en", "America/New_York")).toBe("1:05 AM");
  });

  it("has the day too when it was another day, where she is", () => {
    expect(savedAtLabel(at, new Date("2027-01-03T01:00:00Z"), "zh", "Asia/Shanghai")).toBe("1月2日 14:05");
    expect(savedAtLabel(at, new Date("2027-01-02T10:00:00Z"), "en", "America/Los_Angeles")).toBe("Jan 1, 10:05 PM");
  });
});
