import { describe, expect, it } from "vitest";
import { positionGroup, rosterGroups } from "@/features/teams/roster";

describe("roster groups", () => {
  it("groups ESPN positions by their first part", () => {
    expect(positionGroup("Point Guard")).toBe("guard");
    expect(positionGroup("Small Forward")).toBe("forward");
    expect(positionGroup("Forward-Center")).toBe("forward");
    expect(positionGroup("Center-Forward")).toBe("center");
    expect(positionGroup("Guard-Forward")).toBe("guard");
    expect(positionGroup(undefined)).toBe("other");
  });

  it("lists forwards, centers and guards, starters first, then by minutes, then by salary", () => {
    const p = (id: string, position: string, salary = 0) => ({ id, position, salary });
    const minutes: Record<string, number> = { f1: 20, f2: 34, f3: 30, c1: 25, g1: 10 };
    const groups = rosterGroups(
      [
        p("g1", "Guard"),
        p("f1", "Forward"),
        p("f2", "Forward"),
        p("f3", "Forward"),
        p("f4", "Forward", 9),
        p("f5", "Forward", 1),
        p("c1", "Center"),
      ],
      new Set(["f1", "g1"]),
      (id) => minutes[id],
      (x) => x.salary,
    );
    expect(groups.map((g) => [g.group, g.players.map((x) => x.id)])).toEqual([
      ["forward", ["f1", "f2", "f3", "f4", "f5"]],
      ["center", ["c1"]],
      ["guard", ["g1"]],
    ]);
  });
});
