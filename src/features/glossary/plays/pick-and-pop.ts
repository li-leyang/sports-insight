import { steps } from "./build";
import type { Play } from "./types";

/** Pick-and-pop: a stretch big screens at the top, then steps out behind the arc instead of rolling. */
export const pickAndPop: Play = {
  termId: "pick-and-pop",
  summary: {
    en: "Pick-and-pop: 4 screens for 1 at the top, 1 drives right off it, and instead of rolling 4 steps out behind the arc on the other side for a catch-and-shoot three.",
    zh: "挡拆外弹：4 号在弧顶为 1 号掩护，1 号借掩护向右突破，4 号不顺下，而是向另一侧拉到三分线外，接球投三分。",
  },
  assumptions: {
    en: "Offense only. A high ball screen for a right-handed guard; the screener is a shooting big (4), and 5 waits in the left dunker spot. 4 pops to the top-left, behind the drive; some teams pop to the wing instead.",
    zh: "只画进攻方。右手持球人的弧顶高位挡拆；掩护人是能投射的内线 4 号，5 号在左侧底线附近（dunker spot）等候。4 号向持球人身后的左侧弧顶外弹；也有球队外弹到 45 度。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 up top, 4 at the right elbow, 5 in the left dunker spot, 2 in the right corner, 3 on the left wing.",
        zh: "落位：1 号弧顶，4 号在右肘区，5 号在左侧底线附近，2 号在右侧底角，3 号在左侧 45 度。",
      },
      at: { "1": [0, 33], "2": [22.5, 3], "3": [-18, 22], "4": [8, 19.5], "5": [-9, 4.5] },
      ball: "1",
    },
    {
      caption: { en: "4 comes up and screens for 1.", zh: "4 号上提，为 1 号掩护。" },
      at: { "4": [3.5, 30.5] },
      actions: [{ type: "screen", player: "4", toward: [0, 29.5] }],
    },
    {
      caption: {
        en: "1 drives right off the screen; 4 pops back out behind the arc instead of rolling.",
        zh: "1 号借掩护向右突破；4 号不顺下，退到三分线外。",
      },
      at: { "1": [8.5, 26], "4": [-5, 31] },
      actions: [
        { type: "dribble", player: "1", via: [5.5, 34] },
        { type: "cut", player: "4", via: [0, 32.5] },
      ],
    },
    {
      caption: {
        en: "With the defense pulled to the drive, 1 kicks it back to 4 for the three.",
        zh: "防守被突破吸引，1 号回传给外弹的 4 号投三分。",
      },
      actions: [{ type: "pass", from: "1", to: "4" }],
    },
  ),
};
