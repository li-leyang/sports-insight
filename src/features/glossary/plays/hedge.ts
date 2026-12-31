import type { Play } from "./types";

/** A hard hedge (show) against a high pick-and-roll: x5 jumps out, x1 gets over, x5 recovers, x3 tags the roll. */
export const hedge: Play = {
  termId: "hedge",
  summary: {
    en: "Hedge (show): x5 jumps out above the screen into 1's path so 1 has to swing wide, x1 fights over the top, then x5 recovers to the rolling 5 while the low man x3 tags him and gets back to the corner.",
    zh: "延误（高位扑防）：x5 在掩护上方扑出挡住 1 号的突破路线，逼他绕远，x1 从上方追回；随后 x5 回防顺下的 5 号，弱侧底线的 x3 先协防顺下者再回到底角。",
  },
  assumptions: {
    en: "A hard hedge against a high ball screen for a right-handed guard. The low man who tags the roller is the weak-side corner defender (x3), and x4 sinks to cover for him; teams assign the tag differently. A soft show would stay closer to the screen.",
    zh: "假设对右手持球人的弧顶高位挡拆做强硬扑出（hard hedge）。协防顺下者的是弱侧底角的防守人 x3，x4 下沉补位；各队协防分工不同。软扑（soft show）则离掩护更近。",
  },
  steps: [
    {
      caption: {
        en: "Setup: 1 has the ball up top, 5 at the right elbow; each defender is between his man and the rim.",
        zh: "落位：1 号弧顶持球，5 号在右肘区；每名防守人站在对位球员和篮筐之间。",
      },
      players: [
        { id: "1", at: [0, 33], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [8, 19.5] },
        { id: "x1", at: [0, 29.5] },
        { id: "x2", at: [19.5, 5.5] },
        { id: "x3", at: [-18.5, 6.5] },
        { id: "x4", at: [-14.5, 20] },
        { id: "x5", at: [5, 16.5] },
      ],
      actions: [],
    },
    {
      caption: {
        en: "5 screens x1. x5 comes up with him, to the level of the screen.",
        zh: "5 号掩护 x1，x5 跟着上提到掩护的高度。",
      },
      players: [
        { id: "1", at: [0, 33], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [3.5, 30.5] },
        { id: "x1", at: [0, 29.5] },
        { id: "x2", at: [19.5, 5.5] },
        { id: "x3", at: [-18.5, 6.5] },
        { id: "x4", at: [-14.5, 20] },
        { id: "x5", at: [5.5, 27] },
      ],
      actions: [
        { type: "screen", player: "5", on: "x1" },
        { type: "cut", player: "x5" },
      ],
    },
    {
      caption: {
        en: "The hedge: x5 jumps out into 1's path, so 1 has to swing wide and back. x1 fights over the top.",
        zh: "扑出：x5 跳出挡在 1 号的突破路线上，逼他向外、向后绕。x1 从掩护上方追回。",
      },
      players: [
        { id: "1", at: [10, 33.5], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [3.5, 30.5] },
        { id: "x1", at: [6.5, 35.5] },
        { id: "x2", at: [19.5, 5.5] },
        { id: "x3", at: [-18.5, 6.5] },
        { id: "x4", at: [-14.5, 20] },
        { id: "x5", at: [7.5, 30.5] },
      ],
      actions: [
        { type: "dribble", player: "1", via: [5, 35] },
        { type: "cut", player: "x1", via: [2.5, 34.5] },
        { type: "cut", player: "x5" },
      ],
    },
    {
      caption: {
        en: "x1 is back in front of 1, so x5 recovers to the rolling 5. Until he gets there, x3 tags the roller and x4 sinks.",
        zh: "x1 回到 1 号身前，x5 回追顺下的 5 号；他赶到之前，x3 先上前挡住顺下者，x4 下沉补位。",
      },
      players: [
        { id: "1", at: [10, 33.5], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [2, 12.5] },
        { id: "x1", at: [8, 30.5] },
        { id: "x2", at: [19.5, 5.5] },
        { id: "x3", at: [-1.5, 10] },
        { id: "x4", at: [-17, 13] },
        { id: "x5", at: [4.5, 16.5] },
      ],
      actions: [
        { type: "cut", player: "5", via: [3, 22] },
        { type: "cut", player: "x1" },
        { type: "cut", player: "x5" },
        { type: "cut", player: "x3" },
        { type: "cut", player: "x4" },
      ],
    },
    {
      caption: {
        en: "x5 is home on 5, so x3 and x4 get back to their men. The hedge bought time without leaving anyone open.",
        zh: "x5 回到 5 号身边，x3、x4 各自回位。扑出争取了时间，又没有放空任何人。",
      },
      players: [
        { id: "1", at: [10, 33.5], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [2, 12.5] },
        { id: "x1", at: [8, 30.5] },
        { id: "x2", at: [19.5, 5.5] },
        { id: "x3", at: [-18.5, 6.5] },
        { id: "x4", at: [-14.5, 20] },
        { id: "x5", at: [2.5, 9.5] },
      ],
      actions: [
        { type: "cut", player: "x5" },
        { type: "cut", player: "x3" },
        { type: "cut", player: "x4" },
      ],
    },
  ],
};
