import { HIGH_PNR, HIGH_PNR_SETUP, steps } from "./build";
import type { Play } from "./types";

/** The scram switch: after a switch leaves a guard on the big, a teammate runs over and trades back. */
export const scramSwitch: Play = {
  termId: "scram-switch",
  summary: {
    en: "Scram switch: 5's screen is switched, so x1, a guard, ends up on 5 as he posts up. Before the ball gets inside, x4 runs across to take 5 and x1 sprints out to x4's man, 4, undoing the mismatch.",
    zh: "二次换防（scram switch）：5 号的掩护被换防，后卫 x1 只能防正在要位的 5 号。球进内线之前，x4 跑过来接防 5 号，x1 冲出去防 x4 原来的对位 4 号，化解错位。",
  },
  assumptions: {
    en: "A high ball screen for a right-handed guard, switched. The scram comes from the weak-side wing (x4), timed while the ball is still out top; teams also scram from the corner. x5 stays on 1, so the big-on-guard matchup on the ball remains.",
    zh: "假设对右手持球人的弧顶高位挡拆，防守换防。二次换防由弱侧 45 度的 x4 完成，趁球还在外线时进行；也有球队让底角防守人来换。x5 继续防 1 号，所以持球端的大防小仍然存在。",
  },
  steps: steps(
    { caption: HIGH_PNR_SETUP, at: HIGH_PNR, ball: "1" },
    {
      caption: { en: "5 screens x1; x5 comes up to switch.", zh: "5 号掩护 x1，x5 上提准备换防。" },
      at: { "5": [3.5, 30.5], x5: [5.5, 27] },
      actions: [
        { type: "screen", player: "5", on: "x1" },
        { type: "cut", player: "x5" },
      ],
    },
    {
      caption: {
        en: "They switch: x5 takes 1, and x1, a guard, picks up 5 rolling: a mismatch.",
        zh: "换防：x5 防 1 号，后卫 x1 接防顺下的 5 号，形成错位。",
      },
      at: { "1": [8, 30], x5: [7, 26.5], "5": [3.5, 20], x1: [1.5, 23] },
      actions: [
        { type: "dribble", player: "1", via: [5, 34.5] },
        { type: "cut", player: "x5" },
        { type: "cut", player: "5" },
        { type: "cut", player: "x1" },
      ],
    },
    {
      caption: {
        en: "5 heads for the block to post the smaller x1. The scram: x4 runs across to take 5, x1 sprints out to 4.",
        zh: "5 号去低位要位，想欺负矮个子 x1。二次换防：x4 跑过来接防 5 号，x1 冲出去防 4 号。",
      },
      at: { "5": [6, 10], x4: [5.5, 13.5], x1: [-14.5, 20] },
      actions: [
        { type: "cut", player: "5" },
        { type: "cut", player: "x4" },
        { type: "cut", player: "x1" },
      ],
    },
  ),
};
