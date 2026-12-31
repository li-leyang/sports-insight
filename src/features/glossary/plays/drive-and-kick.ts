import { steps } from "./build";
import type { Play } from "./types";

/** Drive and kick: the drive pulls a helper off his man, and the pass goes to the man he left. */
export const driveAndKick: Play = {
  termId: "drive-and-kick",
  summary: {
    en: "Drive and kick: 1 drives past x1 into the lane. x2 leaves 2 on the right wing to help stop the drive, so 1 kicks the ball out to 2, and x2 has to run back out at him as he shoots the three.",
    zh: "突分：1 号突破 x1 杀入禁区。x2 离开右侧 45 度的 2 号去协防，1 号随即把球分给 2 号，x2 只能冲回去扑防，2 号投三分。",
  },
  assumptions: {
    en: "The help comes from x2, one pass away on the drive side, the simplest case; often the help comes from the weak side and the kick-out is a second pass. The other defenders hold their spots.",
    zh: "协防来自突破一侧、一传距离的 x2，这是最简单的情况；更常见的是弱侧协防，分球后再转移一次。其余防守人保持原位。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: four out around the arc and 1 up top with the ball; each defender is with his man.",
        zh: "落位：四人分布在三分线外，1 号弧顶持球；每名防守人跟着自己的对位。",
      },
      at: {
        "1": [0, 31],
        "2": [18, 22],
        "3": [-18, 22],
        "4": [-22.5, 3],
        "5": [22.5, 3],
        x1: [0, 27.5],
        x2: [15, 19.5],
        x3: [-14.5, 19],
        x4: [-19, 5],
        x5: [19, 5.5],
      },
      ball: "1",
    },
    {
      caption: {
        en: "1 drives past x1 into the lane; x2 leaves 2 to help.",
        zh: "1 号突破 x1 杀入禁区，x2 离开 2 号去协防。",
      },
      at: { "1": [4, 14], x1: [2.5, 18], x2: [8, 15] },
      actions: [
        { type: "dribble", player: "1", via: [5, 25] },
        { type: "cut", player: "x1" },
        { type: "cut", player: "x2" },
      ],
    },
    {
      caption: { en: "The kick: 1 passes out to the open 2.", zh: "分球：1 号把球分给空位的 2 号。" },
      actions: [{ type: "pass", from: "1", to: "2" }],
    },
    {
      caption: {
        en: "x2 runs back out at 2, too late; 2 shoots the three.",
        zh: "x2 冲回去扑防，为时已晚，2 号投三分。",
      },
      at: { x2: [15, 19] },
      actions: [{ type: "cut", player: "x2" }],
    },
  ),
};
