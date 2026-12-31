import { HIGH_PNR, HIGH_PNR_SETUP, steps } from "./build";
import type { Play } from "./types";

/** At the level: x5 steps up to the height of the screen, slides with the ball, then gets back to the roller. */
export const atTheLevel: Play = {
  termId: "at-the-level",
  summary: {
    en: "At the level: on 5's screen for 1, x5 steps up to the height of the screen, neither dropping nor jumping out. He slides with 1 to take away the pull-up while x1 gets over the screen, then recovers to the rolling 5.",
    zh: "平行站位（at the level）：5 号为 1 号掩护时，x5 上提到与掩护同一高度，既不下沉也不扑出。他横移挡住 1 号的急停跳投，等 x1 从掩护上方追回，再回防顺下的 5 号。",
  },
  assumptions: {
    en: "A high ball screen for a right-handed guard. x5 slides with the ball rather than jumping into his path (that would be a hedge), so no weak-side tag is drawn; many teams still tag. x1 goes over the screen.",
    zh: "假设对右手持球人的弧顶高位挡拆。x5 是跟着持球人横移，而不是扑出挡在路线上（那是延误），所以图中没有画弱侧协防；很多球队仍会安排协防。x1 从掩护上方绕过。",
  },
  steps: steps(
    { caption: HIGH_PNR_SETUP, at: HIGH_PNR, ball: "1" },
    {
      caption: {
        en: "5 screens x1; x5 steps up to the level of the screen, right beside it.",
        zh: "5 号掩护 x1，x5 上提到掩护同一高度，就在掩护旁边。",
      },
      at: { "5": [3.5, 30.5], x5: [7, 29.5] },
      actions: [
        { type: "screen", player: "5", on: "x1" },
        { type: "cut", player: "x5" },
      ],
    },
    {
      caption: {
        en: "1 comes off; x5 slides with him at the level, taking away the pull-up. x1 fights over the top.",
        zh: "1 号借掩护出来，x5 在同一高度横移，封住急停跳投。x1 从掩护上方追回。",
      },
      at: { "1": [9.5, 31], x5: [8.5, 27.5], x1: [6, 33.5] },
      actions: [
        { type: "dribble", player: "1", via: [5.5, 34.5] },
        { type: "cut", player: "x5" },
        { type: "cut", player: "x1", via: [2.5, 34.5] },
      ],
    },
    {
      caption: {
        en: "x1 is back in front of 1, so x5 gets back to 5 on the roll, between him and the rim.",
        zh: "x1 回到 1 号身前，x5 回防顺下的 5 号，卡在他和篮筐之间。",
      },
      at: { x1: [7.5, 28], x5: [3, 11.5], "5": [2, 15] },
      actions: [
        { type: "cut", player: "x1" },
        { type: "cut", player: "x5" },
        { type: "cut", player: "5", via: [4, 24] },
      ],
    },
  ),
};
