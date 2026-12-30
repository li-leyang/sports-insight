import { describe, expect, it } from "vitest";
import {
  changeKind,
  coveredForToday,
  injuryChanges,
  injuryItem,
  lastReported,
  netChanges,
  orderInjuryTeams,
  reporterOfComment,
} from "@/features/brief/injuries";
import type { InjuryChange, InjuryRow } from "@/features/brief/model";

const row = (playerId: string, status: string, over: Partial<InjuryRow> = {}): InjuryRow => ({
  playerId,
  teamId: "9",
  name: `Player ${playerId}`,
  status,
  ...over,
});
const NOW = "2026-12-28T20:00:00.000Z";

describe("injuryChanges", () => {
  it("has none on the first read", () => {
    expect(injuryChanges(undefined, [row("1", "Out")], NOW)).toEqual([]);
  });

  it("finds who was added, whose status moved and who came off the list", () => {
    const before = [row("1", "Day-To-Day"), row("2", "Out"), row("3", "Questionable")];
    const after = [row("1", "Out", { injury: "Shoulder" }), row("2", "Out"), row("4", "Questionable")];
    expect(injuryChanges(before, after, NOW)).toEqual([
      {
        playerId: "1",
        teamId: "9",
        name: "Player 1",
        from: "Day-To-Day",
        to: "Out",
        injury: "Shoulder",
        comment: undefined,
        at: NOW,
      },
      {
        playerId: "4",
        teamId: "9",
        name: "Player 4",
        from: undefined,
        to: "Questionable",
        injury: undefined,
        comment: undefined,
        at: NOW,
      },
      { playerId: "3", teamId: "9", name: "Player 3", from: "Questionable", injury: undefined, at: NOW },
    ]);
  });
});

describe("injuryItem", () => {
  it("is an item of the change's story, crediting who reported it", () => {
    const item = injuryItem({
      playerId: "4433247",
      teamId: "16",
      name: "Jonathan Kuminga",
      from: "Day-To-Day",
      to: "Out",
      injury: "Shoulder",
      comment: "Kuminga will miss Tuesday's game, Brad Rowland of the Locked On Podcast Network reports.",
      at: NOW,
    });
    expect(item).toMatchObject({
      id: `injury:4433247:${NOW}`,
      kind: "injury",
      topic: "injury",
      title: "Jonathan Kuminga (Shoulder): Day-To-Day -> Out",
      players: ["4433247"],
      teams: ["16"],
      reporter: "Brad Rowland",
      url: "https://www.espn.com/nba/player/_/id/4433247",
    });
  });

  it("says when a player comes off the list", () => {
    expect(injuryItem({ playerId: "1", teamId: "9", name: "A B", from: "Out", at: NOW }).title).toBe(
      "A B: Out -> Cleared",
    );
  });
});

describe("reporterOfComment", () => {
  it.each([
    [
      "Gueye (foot) will be re-evaluated in two weeks, Brad Rowland of the Locked On Podcast Network reports.",
      "Brad Rowland",
    ],
    ["Traore will be re-evaluated in 8-10 weeks, Michael Scotto of HoopsHype.com reports.", "Michael Scotto"],
    ["Curry is listed as day-to-day.", undefined],
  ])("%s", (comment, who) => {
    expect(reporterOfComment(comment)).toBe(who);
  });
});

describe("the injury list's order", () => {
  const team = (id: string, name: string, updatedAt?: string) => ({ id, name, updatedAt });

  it("puts her teams first, then the most recently updated, then by name", () => {
    const teams = [
      team("1", "Hawks", "2026-12-29T10:00:00.000Z"),
      team("2", "Celtics", "2026-12-30T06:00:00.000Z"),
      team("9", "Warriors", "2026-12-28T10:00:00.000Z"),
      team("3", "Nets"),
      team("4", "Bulls"),
    ];
    expect(orderInjuryTeams(teams, new Set(["9"]), "en").map((t) => t.name)).toEqual([
      "Warriors",
      "Celtics",
      "Hawks",
      "Bulls",
      "Nets",
    ]);
  });

  it("dates a team by its latest entry, skipping entries without a readable date", () => {
    expect(
      lastReported([
        { reportedAt: "2026-12-29T10:00:00+00:00" },
        { reportedAt: "2026-12-30T06:25:00+00:00" },
        { reportedAt: "soon" },
        {},
      ]),
    ).toBe("2026-12-30T06:25:00.000Z");
    expect(lastReported([{}])).toBeUndefined();
  });
});

describe("netChanges", () => {
  const change = (
    playerId: string,
    from: string | undefined,
    to: string | undefined,
    at: string,
    over: Partial<InjuryChange> = {},
  ): InjuryChange => ({
    playerId,
    teamId: "9",
    name: `Player ${playerId}`,
    from,
    to,
    at: `2026-12-29T${at}:00.000Z`,
    ...over,
  });

  it("nets each player's changes from his first status to his last, newest first", () => {
    const net = netChanges([
      change("1", "Day-To-Day", "Out", "02:31"),
      change("1", "Out", "Day-To-Day", "06:46"),
      change("2", "Questionable", "Doubtful", "03:00"),
      change("2", "Doubtful", "Out", "05:00", { injury: "Knee", comment: "Ruled out." }),
      change("3", undefined, "Day-To-Day", "04:00", { injury: "Ankle" }),
      change("4", "Out", undefined, "01:00", { injury: "Calf" }),
    ]);
    // Player 1 went Out and back to Day-To-Day: no change.
    expect(net.map((c) => [c.playerId, c.from, c.to, c.kind])).toEqual([
      ["2", "Questionable", "Out", "worse"],
      ["3", undefined, "Day-To-Day", "listed"],
      ["4", "Out", undefined, "cleared"],
    ]);
    expect(net[0]).toMatchObject({ injury: "Knee", comment: "Ruled out.", at: "2026-12-29T05:00:00.000Z" });
  });

  it("drops a player listed and taken off again, whatever order the changes come in", () => {
    expect(
      netChanges([change("5", "Day-To-Day", undefined, "03:16"), change("5", undefined, "Day-To-Day", "03:01")]),
    ).toEqual([]);
  });

  it("keeps the injury a player came off the list with", () => {
    const [net] = netChanges([
      change("6", undefined, "Out", "01:00", { injury: "Hamstring" }),
      change("6", "Out", "Day-To-Day", "02:00"),
    ]);
    expect(net).toMatchObject({ from: undefined, to: "Day-To-Day", injury: "Hamstring", kind: "listed" });
  });
});

describe("changeKind", () => {
  it("tells worse from better by how long a status keeps him off", () => {
    expect(changeKind("Day-To-Day", "Out")).toBe("worse");
    expect(changeKind("Out", "Questionable")).toBe("better");
    expect(changeKind("Out For Season", "Out")).toBe("better");
    expect(changeKind(undefined, "Out")).toBe("listed");
    expect(changeKind("Out", undefined)).toBe("cleared");
  });
});

describe("coveredForToday", () => {
  const game = (id: string, date: string) => ({ id, date });
  const now = Date.parse("2026-12-30T18:00:00Z");

  it("takes her games of today, in her time zone, and the next one after", () => {
    const games = [
      game("late", "2027-01-02T00:30:00Z"),
      game("next", "2026-12-31T03:00:00Z"),
      game("tonight", "2026-12-31T01:00:00Z"),
      game("yesterday", "2026-12-29T03:00:00Z"),
      game("after", "2027-01-01T03:00:00Z"),
    ];
    // In Los Angeles, 01:00Z and 03:00Z on the 31st are the 30th's evening: both today; the next is the 31st's.
    expect(coveredForToday(games, now, "America/Los_Angeles").map((g) => g.id)).toEqual(["tonight", "next", "after"]);
    // In UTC both are tomorrow's: no game today, and only the first one after counts.
    expect(coveredForToday(games, now, "UTC").map((g) => g.id)).toEqual(["tonight"]);
    expect(coveredForToday([], now, "UTC")).toEqual([]);
  });
});
