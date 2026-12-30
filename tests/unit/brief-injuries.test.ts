import { describe, expect, it } from "vitest";
import {
  injuryChanges,
  injuryItem,
  lastReported,
  orderInjuryTeams,
  reporterOfComment,
} from "@/features/brief/injuries";
import type { InjuryRow } from "@/features/brief/model";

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
