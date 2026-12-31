import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { currentStep } from "@/features/postgame/components/interview-steps";
import { isClose } from "@/features/postgame/checkpoints";
import { orderedPicks, withoutPick, withPick, type PrPick } from "@/features/postgame/picks";
import type { SessionView } from "@/features/postgame/types";

const game = (homeScore: number, awayScore: number, period = 4, state: "in" | "post" = "in") => ({
  state,
  period,
  clock: "3:00",
  homeScore,
  awayScore,
});
const pick = (playerId: string, teamId: string): PrPick => ({ playerId, teamId, at: "t" });

describe("two picks, one on each team", () => {
  it("open only in a close game: the last 5 minutes of the fourth or overtime, within 10, never at the final", () => {
    expect(isClose(game(100, 90))).toBe(true);
    expect(isClose(game(100, 89))).toBe(false);
    expect(isClose({ ...game(90, 90), clock: "5:01" })).toBe(false);
    expect(isClose(game(120, 110, 5))).toBe(true);
    expect(isClose(game(100, 98, 4, "post"))).toBe(false);
  });

  it("outside a close game, a new pick is the only one", () => {
    expect(withPick([], pick("a", "21"), false)).toEqual([pick("a", "21")]);
    expect(withPick([pick("a", "21")], pick("b", "9"), false)).toEqual([pick("b", "9")]);
    expect(withPick([pick("a", "21")], pick("c", "21"), false)).toEqual([pick("c", "21")]);
  });

  it("in a close game, one a team: a new pick joins the other team's, or takes its own team's place", () => {
    const one = withPick([], pick("a", "21"), true);
    const both = withPick(one, pick("b", "9"), true);
    expect(both).toEqual([pick("a", "21"), pick("b", "9")]);
    expect(withPick(both, pick("c", "21"), true)).toEqual([pick("c", "21"), pick("b", "9")]);
    expect(withPick(both, pick("d", "9"), true)).toEqual([pick("a", "21"), pick("d", "9")]);
  });

  it("a game no longer close keeps its two picks: a change stays on its team, and she can drop one", () => {
    const both = [pick("a", "21"), pick("b", "9")];
    expect(withPick(both, pick("c", "9"), false)).toEqual([pick("a", "21"), pick("c", "9")]);
    expect(withoutPick(both, "a")).toEqual([pick("b", "9")]);
    // Then one again: a new pick replaces it.
    expect(withPick(withoutPick(both, "a"), pick("e", "21"), false)).toEqual([pick("e", "21")]);
  });

  it("the same player again changes nothing", () => {
    const both = [pick("a", "21"), pick("b", "9")];
    expect(withPick(both, { ...pick("a", "21"), at: "later" }, true)).toBe(both);
  });

  it("puts the interviewed team's pick first", () => {
    expect(orderedPicks([pick("a", "21"), pick("b", "9")], "9").map((p) => p.playerId)).toEqual(["b", "a"]);
    expect(orderedPicks([pick("a", "21"), pick("b", "9")], undefined).map((p) => p.playerId)).toEqual(["a", "b"]);
  });
});

describe("the steps", () => {
  const session: SessionView = { id: "s", mode: "single", picks: [] };
  const ticked = [
    { teamId: "21", playerId: "1", slot: 1 },
    { teamId: "9", playerId: "2", slot: 1 },
  ];
  it("go pick, send, PR confirms, interview; a changed list is to send again", () => {
    expect(currentStep([], session)).toBe("pick");
    expect(currentStep(ticked, session)).toBe("send");
    const sent = { ...session, prSent: { at: "x", players: ["2", "1"] } };
    expect(currentStep(ticked, sent)).toBe("waiting");
    expect(currentStep([...ticked, { teamId: "9", playerId: "3", slot: 2 }], sent)).toBe("send");
    expect(currentStep(ticked, { ...sent, picks: [pick("2", "9")] })).toBe("interview");
    // PR told her directly, before she sent anything: the interview all the same.
    expect(currentStep(ticked, { ...session, picks: [pick("1", "21")] })).toBe("interview");
  });
});

describe("migration 0030", () => {
  const sql = readFileSync("supabase/migrations/0030_postgame_two_picks.sql", "utf8");
  it("only adds the other team's pick, never two on one team, never a second without a first", () => {
    expect(sql).not.toMatch(/\bdrop\b/i);
    expect(sql).toContain("add column confirmed_other_player_id text");
    expect(sql).toContain("add column confirmed_other_team_id text");
    expect(sql).toContain("add column confirmed_other_at timestamptz");
    expect(sql).toContain("confirmed_other_team_id <> confirmed_team_id");
    expect(sql).toContain("confirmed_player_id is not null");
    expect(sql).toMatch(/grant update \(confirmed_other_player_id, confirmed_other_team_id, confirmed_other_at\)/);
  });
});
