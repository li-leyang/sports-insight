import type { Play } from "./types";

/** Basic Horns: bigs at both elbows, shooters in the corners; 1 takes 5's screen, 5 rolls and 4 pops. */
export const horns: Play = {
  termId: "horns",
  summary: {
    en: "Horns: 4 and 5 stand at the elbows with 2 and 3 in the corners. Both bigs step up to screen, 1 takes 5's screen to the right, 5 rolls to the rim, 4 pops out behind the arc and 1 passes to him for a three.",
    zh: "牛角战术：4、5 号站在两侧肘区，2、3 号在底角。两名内线上提掩护，1 号借 5 号的掩护向右突破，5 号顺下，4 号外弹到三分线外，1 号传给他投三分。",
  },
  assumptions: {
    en: "Offense only, as in a playbook. The basic Horns entry, a ball screen from either elbow; Horns is a family of sets (twist, flare, elbow entry and more) and this is only its simplest action. 1 is assumed to choose 5's side; the pass to the popping 4 is one of two reads, the other is 5 on the roll.",
    zh: "按战术板惯例只画进攻方。这是牛角最基本的打法：两侧肘区都可以做持球掩护。牛角是一类战术（twist、flare、肘区传球等），这里只画最简单的一种。假设 1 号选择 5 号这一侧；传给外弹的 4 号是两个选择之一，另一个是顺下的 5 号。",
  },
  steps: [
    {
      caption: {
        en: "Setup: 1 up top with the ball, 4 and 5 at the elbows, 2 and 3 in the corners: the horns.",
        zh: "落位：1 号弧顶持球，4、5 号在两侧肘区，2、3 号在底角，形如牛角。",
      },
      players: [
        { id: "1", at: [0, 33], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-8, 19] },
        { id: "5", at: [8, 19] },
      ],
      actions: [],
    },
    {
      caption: {
        en: "4 and 5 step up: a screen on each side of 1's defender, so 1 can go either way.",
        zh: "4、5 号同时上提，在 1 号防守人两侧各设一个掩护，1 号左右都能走。",
      },
      players: [
        { id: "1", at: [0, 33], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-3.5, 30] },
        { id: "5", at: [3.5, 30] },
      ],
      actions: [
        { type: "screen", player: "4", toward: [0, 29.5] },
        { type: "screen", player: "5", toward: [0, 29.5] },
      ],
    },
    {
      caption: {
        en: "1 takes 5's screen to the right. 5 rolls to the rim; 4 pops out behind the arc.",
        zh: "1 号借 5 号的掩护向右突破。5 号顺下篮下，4 号外弹到三分线外。",
      },
      players: [
        { id: "1", at: [8.5, 26], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-10, 29] },
        { id: "5", at: [1.5, 10.5] },
      ],
      actions: [
        { type: "dribble", player: "1", via: [6, 34.5] },
        { type: "cut", player: "5", via: [4.5, 22] },
        { type: "cut", player: "4" },
      ],
    },
    {
      caption: {
        en: "If the help collapses on 5, 1 kicks it to the popping 4 for an open three.",
        zh: "防守收缩去堵 5 号时，1 号分球给外弹的 4 号投空位三分。",
      },
      players: [
        { id: "1", at: [8.5, 26] },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-10, 29], ball: true },
        { id: "5", at: [1.5, 10.5] },
      ],
      actions: [{ type: "pass", from: "1", to: "4" }],
    },
  ],
};
