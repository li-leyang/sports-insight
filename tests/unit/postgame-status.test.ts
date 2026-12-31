import { describe, expect, it } from "vitest";
import type { GameClock } from "@/features/postgame/checkpoints";
import { momentLabel, resetLabel, scoreLabel } from "@/features/postgame/components/labels";
import {
  autoDoneAt,
  generatePlan,
  interviewStatus,
  interviewTeam,
  isCurrent,
  isEmptyPlan,
  keepNewest,
  checkpointPlan,
  checkpointTeams,
  sameMoment,
  teamsToPrepare,
} from "@/features/postgame/status";
import { nextPacificMidnight } from "@/lib/gemini/quota";

const ids = { home: "21", away: "9" };
const clock = (over: Partial<GameClock>): GameClock => ({
  state: "in",
  period: 4,
  clock: "8:00",
  betweenPeriods: false,
  homeScore: 0,
  awayScore: 0,
  ...over,
});
const H = 3_600_000;

describe("where an interview stands", () => {
  const tip = "2026-12-29T02:00:00Z";
  const ended = "2026-12-29T04:29:22Z";

  it("is upcoming before tip-off, on from then, and done 2 hours after ESPN's final", () => {
    expect(interviewStatus({ state: "pre", date: tip }, undefined, Date.parse(tip) - H)).toBe("upcoming");
    expect(interviewStatus({ state: "in", date: tip }, undefined, Date.parse(tip) + H)).toBe("live");
    const post = { state: "post" as const, date: tip, endedAt: ended };
    expect(autoDoneAt(post)).toBe("2026-12-29T06:29:22.000Z");
    expect(interviewStatus(post, undefined, Date.parse(ended) + 2 * H - 1000)).toBe("live");
    expect(interviewStatus(post, undefined, Date.parse(ended) + 2 * H)).toBe("done");
  });

  it("without ESPN's end time, counts a final game as over 4 hours after tip-off", () => {
    expect(autoDoneAt({ state: "post", date: tip })).toBe("2026-12-29T08:00:00.000Z");
    expect(autoDoneAt({ state: "in", date: tip })).toBeUndefined();
  });

  it("is done once she finished it, whatever the game", () => {
    expect(interviewStatus({ state: "in", date: tip }, { doneAt: tip }, Date.parse(tip))).toBe("done");
  });
});

describe("which team, and whose questions to keep fresh", () => {
  it("interviews the team she chose until the final, else the team ahead (home while tied), then the winner", () => {
    expect(interviewTeam(clock({ homeScore: 50, awayScore: 60 }), ids)).toBe("9");
    expect(interviewTeam(clock({ homeScore: 60, awayScore: 60 }), ids)).toBe("21");
    expect(interviewTeam(clock({ homeScore: 50, awayScore: 60 }), ids, "21")).toBe("21");
    const final = clock({ state: "post", homeScore: 110, awayScore: 107 });
    expect(interviewTeam(final, ids, "9")).toBe("21");
    expect(interviewTeam(final, ids, "9", "9")).toBe("9");
  });

  it("prepares both teams in a close game late, hers first; one otherwise; none before tip-off", () => {
    expect(teamsToPrepare(clock({ period: 3, homeScore: 80, awayScore: 78 }), ids)).toEqual(["21"]);
    expect(teamsToPrepare(clock({ clock: "3:00", homeScore: 99, awayScore: 101 }), ids)).toEqual(["9", "21"]);
    expect(teamsToPrepare(clock({ clock: "3:00", homeScore: 99, awayScore: 101 }), ids, "21")).toEqual(["21", "9"]);
    expect(teamsToPrepare(clock({ clock: "3:00", homeScore: 80, awayScore: 101 }), ids)).toEqual(["9"]);
    expect(teamsToPrepare(clock({ state: "post", homeScore: 110, awayScore: 107 }), ids)).toEqual(["21"]);
    expect(teamsToPrepare(clock({ state: "pre", period: undefined }), ids)).toEqual([]);
  });
});

const snap = (over: { state?: "in" | "post"; period?: number; clock?: string; home?: number; away?: number }) => ({
  state: over.state ?? ("in" as const),
  period: over.period ?? 4,
  clock: over.clock ?? "3:00",
  home: { id: "21", abbreviation: "PHX", score: over.home ?? 100 },
  away: { id: "9", abbreviation: "GS", score: over.away ?? 98 },
});
const game = snap({});

describe("telling moments apart", () => {
  it("is the same moment only with the same score, period, clock and state", () => {
    expect(sameMoment(snap({}), game)).toBe(true);
    expect(sameMoment(snap({ clock: "2:59" }), game)).toBe(false);
    expect(sameMoment(snap({ home: 102 }), game)).toBe(false);
    expect(sameMoment(snap({ period: 3 }), game)).toBe(false);
    expect(sameMoment(snap({ state: "post", clock: "0.0" }), snap({ state: "post", clock: "" }))).toBe(true);
    expect(sameMoment(undefined, game)).toBe(false);
  });

  it("calls a set current while the score holds, and out of date once it is final", () => {
    expect(isCurrent(snap({ clock: "1:00" }), game)).toBe(true);
    expect(isCurrent(snap({ away: 95 }), game)).toBe(false);
    expect(isCurrent(snap({}), { ...game, state: "post" })).toBe(false);
  });
});

let n = 0;
const set = (scope: { playerId?: string; teamId: string }, snapshot = snap({})) => ({
  id: `s${++n}`,
  scenario: scope.playerId ? ("player" as const) : ("team" as const),
  teamId: scope.teamId,
  playerId: scope.playerId,
  createdAt: new Date(Date.UTC(2026, 11, 29, 3, 0, n)).toISOString(),
  snapshot,
});
const ticked = [
  { teamId: "21", playerId: "b" },
  { teamId: "21", playerId: "m" },
  { teamId: "9", playerId: "w" },
];

describe("what Generate writes", () => {
  it("writes every ticked player on both teams and each team's own, PR's pick first, in one run", () => {
    const plan = generatePlan({ sets: [], ticked, teams: ["21"], game, confirmed: ["m"] });
    expect(plan).toEqual({ playerIds: ["m", "b", "w"], teamIds: ["21", "9"] });
  });

  it("for PR's new pick, writes just him, no team questions, and nothing when his are this moment's", () => {
    expect(generatePlan({ sets: [], ticked, teams: ["21"], game, confirmed: ["w"], only: ["w"] })).toEqual({
      playerIds: ["w"],
      teamIds: [],
    });
    const sets = [set({ playerId: "w", teamId: "9" })];
    expect(generatePlan({ sets, ticked, teams: ["21"], game, only: ["w"] })).toEqual({ playerIds: [], teamIds: [] });
    // Two picks in a close game: the interviewed team's first.
    expect(
      generatePlan({ sets: [], ticked, teams: ["21", "9"], game, confirmed: ["w", "b"], only: ["b", "w"] }),
    ).toEqual({
      playerIds: ["b", "w"],
      teamIds: [],
    });
  });

  it("leaves out what was written at this very moment, and writes nothing when all of it was", () => {
    const sets = [set({ playerId: "b", teamId: "21" }), set({ teamId: "21" })];
    expect(generatePlan({ sets, ticked: ticked.slice(0, 2), teams: ["21"], game })).toEqual({
      playerIds: ["m"],
      teamIds: [],
    });
    const all = [...sets, set({ playerId: "m", teamId: "21" })];
    expect(isEmptyPlan(generatePlan({ sets: all, ticked: ticked.slice(0, 2), teams: ["21"], game }))).toBe(true);
    // Unless she insists.
    expect(generatePlan({ sets: all, ticked: ticked.slice(0, 2), teams: ["21"], game, force: true })).toEqual({
      playerIds: ["b", "m"],
      teamIds: ["21"],
    });
    // The clock moved: all of it again.
    const later = snap({ clock: "2:30" });
    expect(generatePlan({ sets: all, ticked: ticked.slice(0, 2), teams: ["21"], game: later }).playerIds).toEqual([
      "b",
      "m",
    ]);
  });
});

describe("what a key moment writes by itself", () => {
  const ids = { home: "21", away: "9" };
  const clock = (home: number, away: number, state: "in" | "post" = "in") => ({
    state,
    period: 4,
    clock: "2:00",
    homeScore: home,
    awayScore: away,
  });

  it("writes for both teams when it is close (late, within 10) or tied, the team ahead otherwise, the winner at the final", () => {
    expect(checkpointTeams(clock(100, 90), ids)).toEqual(["21", "9"]);
    expect(checkpointTeams(clock(92, 92), ids)).toEqual(["21", "9"]);
    expect(checkpointTeams(clock(89, 99), ids)).toEqual(["9", "21"]);
    expect(checkpointTeams(clock(88, 99), ids)).toEqual(["9"]);
    expect(checkpointTeams(clock(100, 89), ids)).toEqual(["21"]);
    expect(checkpointTeams(clock(101, 100, "post"), ids, "21")).toEqual(["21"]);
    // Q4 5:00 is close within 10; the end of Q3 never is: the team ahead, both only when tied.
    expect(checkpointTeams({ ...clock(100, 91), clock: "5:00" }, ids)).toEqual(["21", "9"]);
    const q3End = { state: "in" as const, period: 3, clock: "0.0", betweenPeriods: true };
    expect(checkpointTeams({ ...q3End, homeScore: 80, awayScore: 78 }, ids)).toEqual(["21"]);
    expect(checkpointTeams({ ...q3End, homeScore: 80, awayScore: 80 }, ids)).toEqual(["21", "9"]);
  });

  it("writes every ticked player on those teams, PR's pick always, and nothing for a score already written", () => {
    const old = snap({ home: 90 });
    const both = [...ticked, { teamId: "9", playerId: "c" }];
    // Nobody written yet: all of them, by themselves.
    expect(checkpointPlan({ sets: [], ticked: both, teams: ["21", "9"], game })).toEqual({
      playerIds: ["b", "m", "w", "c"],
      teamIds: ["21", "9"],
    });
    // The team ahead only; PR's pick on the other team still.
    expect(checkpointPlan({ sets: [], ticked: both, teams: ["21"], game, confirmed: ["c"] }).playerIds[0]).toBe("c");
    expect(checkpointPlan({ sets: [], ticked: both, teams: ["21"], game }).teamIds).toEqual(["21"]);
    // Written for an earlier score: again; for this one: not.
    const sets = [
      set({ playerId: "b", teamId: "21" }, old),
      set({ playerId: "m", teamId: "21" }),
      set({ teamId: "21" }),
    ];
    expect(checkpointPlan({ sets, ticked: ticked.slice(0, 2), teams: ["21"], game })).toEqual({
      playerIds: ["b"],
      teamIds: [],
    });
    // Nobody ticked and no questions: nothing.
    expect(isEmptyPlan(checkpointPlan({ sets: [], ticked: [], teams: ["21", "9"], game }))).toBe(true);
  });
});

describe("the sets kept", () => {
  it("keeps the 2 newest of each player and of each team's own, newest first", () => {
    const a = [1, 2, 3].map(() => set({ playerId: "b", teamId: "21" }));
    const t = [1, 2, 3].map(() => set({ teamId: "21" }));
    const kept = keepNewest([...a, ...t]);
    expect(kept.map((s) => s.id)).toEqual([t[2].id, t[1].id, a[2].id, a[1].id]);
  });
});

describe("labels", () => {
  it("names the moment a set was written at, and its score", () => {
    expect(momentLabel({ state: "in", period: 4, clock: "3:00" }, "zh")).toBe("第4节 3:00");
    expect(momentLabel({ state: "in", period: 4, clock: "3:00" }, "en")).toBe("Q4 3:00");
    expect(momentLabel({ state: "in", period: 3, clock: "0.0" }, "zh")).toBe("第3节结束");
    expect(momentLabel({ state: "in", period: 3, clock: "0:00" }, "en")).toBe("End of Q3");
    expect(momentLabel({ state: "in", period: 5, clock: "1:12" }, "zh")).toBe("加时 1:12");
    expect(momentLabel({ state: "in", period: 6, clock: "0.0" }, "en")).toBe("End of 2OT");
    expect(momentLabel({ state: "post", period: 4, clock: "0.0" }, "zh")).toBe("终场");
    expect(momentLabel({ state: "post" }, "en")).toBe("Final");
    expect(scoreLabel(snap({}))).toBe("GS 98-100 PHX");
  });

  it("says when the free quota comes back in her own time zone: midnight Pacific", () => {
    const now = Date.parse("2026-12-29T05:00:00Z");
    const reset = nextPacificMidnight(now).toISOString();
    expect(reset).toBe("2026-12-29T08:00:00.000Z");
    expect(resetLabel(reset, "zh", now, "Asia/Shanghai")).toBe("北京时间下午 4 点");
    expect(resetLabel(reset, "en", now, "Asia/Shanghai")).toBe("at 4 PM Beijing time");
    // In California it is the coming midnight; in New York, just past midnight, 3 in the morning.
    expect(resetLabel(reset, "en", now, "America/Los_Angeles")).toBe("at midnight PST");
    expect(resetLabel(reset, "zh", now, "America/Los_Angeles")).toBe("美西时间午夜 12 点");
    expect(resetLabel(reset, "en", now, "America/New_York")).toBe("at 3 AM EST");
    expect(resetLabel(reset, "zh", now, "America/New_York")).toBe("美东时间凌晨 3 点");
    // Late in the evening in New York: tomorrow.
    const evening = Date.parse("2026-12-29T03:30:00Z");
    expect(resetLabel(reset, "en", evening, "America/New_York")).toBe("tomorrow at 3 AM EST");
    // In summer Pacific time is an hour ahead: 3 PM in Beijing.
    const july = Date.parse("2027-07-01T05:00:00Z");
    expect(resetLabel(nextPacificMidnight(july).toISOString(), "zh", july, "Asia/Shanghai")).toBe("北京时间下午 3 点");
  });
});
