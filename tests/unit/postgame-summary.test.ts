import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { prStage } from "@/features/postgame/components/pr-step";
import { prRequestText, summarize, summaryText } from "@/features/postgame/summary";
import type { PickedQuestionView, SessionView } from "@/features/postgame/types";

let n = 0;
const snapshot = {
  state: "in",
  period: 3,
  clock: "6:00",
  home: { abbreviation: "PHX", score: 70 },
  away: { abbreviation: "GS", score: 66 },
};
const pick = (over: Partial<PickedQuestionView> & { teamId: string }): PickedQuestionView => ({
  id: `p${++n}`,
  setId: `s${n}`,
  index: 0,
  scenario: over.playerId ? "player" : "team",
  question: `Question ${n}?`,
  intent: `意图 ${n}`,
  checkpoint: "manual",
  snapshot: snapshot as PickedQuestionView["snapshot"],
  pickedAt: new Date(Date.UTC(2026, 11, 30, 3, 0, n)).toISOString(),
  ...over,
});

describe("the interview summary", () => {
  const a = pick({ teamId: "21", playerId: "booker" });
  const b = pick({ teamId: "9", playerId: "curry" });
  const c = pick({ teamId: "21", playerId: "allen" });
  const d = pick({ teamId: "21" });
  const e = pick({ teamId: "21", playerId: "booker" });
  const ticked = [
    { playerId: "booker", slot: 1 },
    { playerId: "allen", slot: 2 },
    { playerId: "curry", slot: 1 },
  ];

  it("groups by team (interviewed first) and player (PR's pick first, then as ticked, then the team's own)", () => {
    const groups = summarize([d, b, a, c, e], { teams: ["21", "9"], confirmedId: "allen", ticked });
    expect(groups.map((g) => g.teamId)).toEqual(["21", "9"]);
    expect(groups[0].entries.map((x) => x.playerId)).toEqual(["allen", "booker", undefined]);
    // In the order she picked them.
    expect(groups[0].entries[1].questions.map((q) => q.id)).toEqual([a.id, e.id]);
    // A pick of a player she has unticked since stays, after those ticked.
    const gone = pick({ teamId: "21", playerId: "okogie" });
    expect(
      summarize([gone, a], { teams: ["21"], ticked })
        .at(0)!
        .entries.map((x) => x.playerId),
    ).toEqual(["booker", "okogie"]);
  });

  it("copies as clean text: teams, players (PR's pick marked), numbered questions with angle, moment and score", () => {
    const groups = summarize([a, b, d], { teams: ["21", "9"], confirmedId: "booker", ticked });
    const words = {
      title: "采访汇总 · 勇士 @ 太阳",
      team: (id: string) => (id === "21" ? "太阳" : "勇士"),
      player: (id: string) => ({ booker: "德文·布克", curry: "斯蒂芬·库里" })[id] ?? id,
      prBadge: "PR 指定",
      teamQuestions: "球队通用问题",
      intent: "意图",
    };
    expect(summaryText(groups, words, "zh", "booker")).toBe(
      [
        "采访汇总 · 勇士 @ 太阳",
        "",
        "【太阳】",
        "德文·布克（PR 指定）",
        `1. ${a.question}`,
        `   意图：${a.intent}`,
        "   第3节 6:00 · GS 66-70 PHX",
        "球队通用问题",
        `1. ${d.question}`,
        `   意图：${d.intent}`,
        "   第3节 6:00 · GS 66-70 PHX",
        "",
        "【勇士】",
        "斯蒂芬·库里",
        `1. ${b.question}`,
        `   意图：${b.intent}`,
        "   第3节 6:00 · GS 66-70 PHX",
      ].join("\n"),
    );
    expect(summaryText(groups, { ...words, prBadge: "PR's pick", intent: "Angle" }, "en", "booker")).toContain(
      "德文·布克 (PR's pick)\n1. ",
    );
  });

  it("writes PR's list in English, the interviewed team first", () => {
    expect(
      prRequestText({ away: "GS", home: "PHX" }, [
        { abbreviation: "PHX", players: ["Devin Booker", "Grayson Allen"] },
        { abbreviation: "GS", players: [] },
      ]),
    ).toBe("Post-game interview request, GS @ PHX:\nPHX: Devin Booker, Grayson Allen");
  });
});

describe("the step with PR", () => {
  const session: SessionView = { id: "s", mode: "single" };
  const ticked = [
    { teamId: "21", playerId: "1", slot: 1 },
    { teamId: "9", playerId: "2", slot: 1 },
  ];
  it("goes pick, send, waiting, confirmed; a changed list is to send again", () => {
    expect(prStage([], session)).toBe("pick");
    expect(prStage(ticked, session)).toBe("send");
    const sent = { ...session, prSent: { at: "x", players: ["2", "1"] } };
    expect(prStage(ticked, sent)).toBe("waiting");
    expect(prStage([...ticked, { teamId: "9", playerId: "3", slot: 2 }], sent)).toBe("send");
    expect(prStage(ticked, { ...sent, confirmed: { playerId: "2", teamId: "9", at: "y" } })).toBe("confirmed");
  });
});

describe("migration 0029", () => {
  const sql = readFileSync("supabase/migrations/0029_postgame_round_three.sql", "utf8");
  it("keeps picks apart from their sets, so pruning a set leaves them", () => {
    const table = sql.slice(sql.indexOf("create table public.postgame_picked_questions"));
    expect(table).toContain("set_id uuid not null");
    expect(table).not.toMatch(/references public\.postgame_question_sets/);
    expect(table).toContain("unique (session_id, set_id, question_index)");
    expect(sql).toContain("alter table public.postgame_picked_questions enable row level security;");
    expect(sql).toContain("grant select, insert, delete on public.postgame_picked_questions to authenticated;");
  });
  it("allows 2 minutes left in the fourth, and keeps 3 for older sets", () => {
    expect(sql.match(/q4_\[23\]min/g)).toHaveLength(3);
    expect(sql).toContain("add column pr_sent_at timestamptz");
  });
});
