import { steps } from "./build";
import type { Play } from "./types";

/** The flare: a screen on the ball side of the shooter's defender, and the shooter drifts away from the ball. */
export const flareScreen: Play = {
  termId: "flare-screen",
  summary: {
    en: "Flare screen: with the ball on the right wing, 5 screens on the ball side of 2's defender at the top. 2 drifts away from the ball to the left wing, 5 dives to the rim, and 1 throws the skip pass to 2 for the three.",
    zh: "外撤掩护（flare）：球在右侧 45 度，5 号在弧顶 2 号防守人靠球的一侧掩护。2 号向远离球的方向退到左侧 45 度，5 号顺下，1 号转移长传给 2 号投三分。",
  },
  assumptions: {
    en: "Offense only. 2's defender is assumed to sit on the ball side of him, as he would helping on 1; the screen is set there and 2 fades to the weak-side wing. The screener's dive is one follow-up; he can also pop.",
    zh: "只画进攻方。假设 2 号的防守人站在他靠球的一侧（在帮防 1 号）；掩护就设在那里，2 号退到弱侧 45 度。掩护人顺下是后续选择之一，也可以外弹。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 has the ball on the right wing, 2 at the top, 5 at the left elbow, 3 and 4 in the corners.",
        zh: "落位：1 号在右侧 45 度持球，2 号在弧顶，5 号在左肘区，3、4 号在底角。",
      },
      at: { "1": [18, 22], "2": [0, 31], "3": [-22.5, 3], "4": [22.5, 3], "5": [-8, 19.5] },
      ball: "1",
    },
    {
      caption: {
        en: "5 comes up and screens on the ball side of 2's defender.",
        zh: "5 号上提，在 2 号防守人靠球的一侧掩护。",
      },
      at: { "5": [5.5, 27.5] },
      actions: [{ type: "screen", player: "5", toward: [2.5, 29.5], via: [-1, 22] }],
    },
    {
      caption: {
        en: "2 flares away from the ball to the left wing; 5 dives to the rim.",
        zh: "2 号向远离球的方向退到左侧 45 度，5 号顺下。",
      },
      at: { "2": [-17, 25], "5": [2, 11] },
      actions: [
        { type: "cut", player: "2", via: [-7, 33] },
        { type: "cut", player: "5" },
      ],
    },
    {
      caption: { en: "1 skips it across to 2 for the three.", zh: "1 号转移长传给 2 号投三分。" },
      actions: [{ type: "pass", from: "1", to: "2" }],
    },
  ),
};
