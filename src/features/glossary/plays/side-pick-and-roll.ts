import { steps } from "./build";
import type { Play } from "./types";

/** The side pick-and-roll: a screen on the wing, set on the middle side, to turn the ball handler into the lane. */
export const sidePickAndRoll: Play = {
  termId: "side-pick-and-roll",
  summary: {
    en: "Side pick-and-roll: on the right wing, 5 comes up from the block and screens on the middle side of 1's defender; 1 turns the corner toward the middle, 5 rolls down the right side of the lane, and 1 hits him.",
    zh: "侧翼挡拆：在右侧 45 度，5 号从低位上来，在 1 号防守人靠中路的一侧掩护；1 号向中路突破，5 号沿禁区右侧顺下，1 号传给他。",
  },
  assumptions: {
    en: "Offense only. The screen is set on the middle side so 1 can turn toward the middle (against ICE it would be pushed to the sideline instead: see ICE). 2 is in the ball-side corner, 3 and 4 spaced on the weak side.",
    zh: "只画进攻方。掩护设在靠中路的一侧，让 1 号能往中路走（遇到 ICE 防守则会被逼向边线，见 ICE 条目）。2 号在强侧底角，3、4 号在弱侧拉开。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 has the ball on the right wing, 2 in the right corner, 5 on the right block, 3 and 4 on the left.",
        zh: "落位：1 号在右侧 45 度持球，2 号在右侧底角，5 号在右侧低位，3、4 号在左侧。",
      },
      at: { "1": [19, 24], "2": [22.5, 3], "3": [-18, 22], "4": [-8, 31], "5": [9, 8] },
      ball: "1",
    },
    {
      caption: {
        en: "5 comes up from the block and screens on the middle side of 1's defender.",
        zh: "5 号从低位上提，在 1 号防守人靠中路的一侧掩护。",
      },
      at: { "5": [14, 24.5] },
      actions: [{ type: "screen", player: "5", toward: [16.5, 21.5], via: [11, 15] }],
    },
    {
      caption: {
        en: "1 turns the corner toward the middle; 5 rolls down the right side of the lane.",
        zh: "1 号绕过掩护向中路突破，5 号沿禁区右侧顺下。",
      },
      at: { "1": [8, 21], "5": [5, 9] },
      actions: [
        { type: "dribble", player: "1", via: [15.5, 29] },
        { type: "cut", player: "5", via: [11, 17] },
      ],
    },
    {
      caption: { en: "1 hits 5 on the roll.", zh: "1 号传给顺下的 5 号。" },
      actions: [{ type: "pass", from: "1", to: "5" }],
    },
  ),
};
