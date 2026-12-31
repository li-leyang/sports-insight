import { HIGH_PNR, HIGH_PNR_SETUP, steps } from "./build";
import type { Play } from "./types";

/** The low man: the weak-side defender nearest the baseline steps in to tag the roller. */
export const lowMan: Play = {
  termId: "low-man",
  summary: {
    en: "Low man: 5 screens for 1 and x5 steps up to contain the ball, so 5 rolls free. x3, the weak-side defender nearest the baseline, leaves 3 in the corner to tag 5 in the lane, x4 sinks to cover both 3 and 4, and when 1 throws to 3 in the corner, x4 runs out at him.",
    zh: "弱侧底线协防人：5 号给 1 号掩护，x5 上前封堵持球人，5 号顺下无人看管。弱侧离底线最近的 x3 离开底角的 3 号，到禁区碰撞阻滞 5 号；x4 收缩兼顾 3 号和 4 号；1 号传给底角的 3 号时，x4 冲出去扑防。",
  },
  assumptions: {
    en: "x5 is assumed to step up high to contain 1 (as in a hedge or show), so the roller needs a tag. The low man is the corner defender here; with no one in the corner it is the weak-side wing's defender. x4's split and closeout is the usual follow-up.",
    zh: "假设 x5 上前高位封堵 1 号（类似扑防或佯扑），所以顺下的 5 号需要有人碰撞。这里的底线协防人是底角的防守人；如果底角没人，就由弱侧 45 度的防守人承担。x4 兼顾两人并扑防是常见的后续轮转。",
  },
  steps: steps(
    { caption: HIGH_PNR_SETUP, at: HIGH_PNR, ball: "1" },
    {
      caption: { en: "5 comes up and screens x1.", zh: "5 号上提掩护 x1。" },
      at: { "5": [3.5, 30.5] },
      actions: [{ type: "screen", player: "5", on: "x1" }],
    },
    {
      caption: {
        en: "1 comes off the screen; x5 steps up to contain him, and 5 rolls to the rim behind x5.",
        zh: "1 号借掩护突破，x5 上前封堵他，5 号从 x5 身后顺下。",
      },
      at: { "1": [8, 26], x1: [6, 29.5], x5: [8.5, 22.5], "5": [2, 15] },
      actions: [
        { type: "dribble", player: "1", via: [5.5, 34] },
        { type: "cut", player: "x1", via: [3, 34.5] },
        { type: "cut", player: "x5" },
        { type: "cut", player: "5", via: [3, 24] },
      ],
    },
    {
      caption: {
        en: "The low man: x3 leaves the corner and tags 5 in the lane; x4 sinks between 3 and 4.",
        zh: "底线协防：x3 离开底角，在禁区碰撞阻滞 5 号；x4 收缩到 3 号和 4 号之间。",
      },
      at: { "5": [1.5, 9.5], x3: [-1.5, 8], x4: [-15, 13] },
      actions: [
        { type: "cut", player: "5" },
        { type: "cut", player: "x3" },
        { type: "cut", player: "x4" },
      ],
    },
    {
      caption: {
        en: "1 throws to 3 in the corner the low man left; x4 runs out at him.",
        zh: "1 号传给底线协防人留下的底角空位 3 号，x4 冲出去扑防。",
      },
      at: { x4: [-19.5, 6.5] },
      actions: [
        { type: "pass", from: "1", to: "3" },
        { type: "cut", player: "x4" },
      ],
    },
  ),
};
