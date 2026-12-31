import { steps } from "./build";
import type { Play } from "./types";

/** A post double: the passer's defender drops down to trap the post, and the defense rotates behind it. */
export const doubleTeam: Play = {
  termId: "double-team",
  summary: {
    en: "Double-team: 2 throws it into 5 on the right block. x2 leaves 2 and drops down to trap 5 with x5, x1 sinks to guard both 1 and 2, and x3 sinks to the lane. 5 passes out of the double to 2, and x1 runs out at him.",
    zh: "包夹：2 号把球传给右侧低位的 5 号。x2 离开 2 号下压，与 x5 一起包夹 5 号；x1 收缩兼顾 1 号和 2 号，x3 收缩到禁区。5 号从包夹中把球传给 2 号，x1 冲出去扑防。",
  },
  assumptions: {
    en: "The double comes from the passer's defender, the most common post double; teams also double from the baseline or the top. 5 makes the right read, back out to the passer, and the defense recovers.",
    zh: "包夹来自传球人的防守者，这是最常见的低位包夹；也有球队从底线或弧顶包夹。5 号做出正确判断，把球回传给传球人，防守随之补位。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 2 has the ball on the right wing, 5 posts on the right block with x5 behind him.",
        zh: "落位：2 号在右侧 45 度持球，5 号在右侧低位要位，x5 在他身后。",
      },
      at: {
        "1": [0, 31],
        "2": [18, 22],
        "3": [-18, 22],
        "4": [-22.5, 3],
        "5": [10.5, 9],
        x1: [3, 27],
        x2: [15.5, 19.5],
        x3: [-9, 16],
        x4: [-16, 6],
        x5: [7.7, 8],
      },
      ball: "2",
    },
    {
      caption: { en: "2 throws it into 5 in the post.", zh: "2 号传球给低位的 5 号。" },
      actions: [{ type: "pass", from: "2", to: "5" }],
      facing: { "5": 150 },
    },
    {
      caption: {
        en: "The double: x2 drops down to trap 5 with x5; x1 sinks between 1 and 2, x3 into the lane.",
        zh: "包夹：x2 下压，与 x5 一起夹住 5 号；x1 收缩到 1 号和 2 号之间，x3 收缩到禁区。",
      },
      at: { x2: [13, 11.5], x1: [8, 25], x3: [-4, 13] },
      actions: [
        { type: "cut", player: "x2" },
        { type: "cut", player: "x1" },
        { type: "cut", player: "x3" },
      ],
      facing: { "5": 150 },
    },
    {
      caption: {
        en: "5 passes out of the double to 2; x1 runs out at him.",
        zh: "5 号从包夹中把球传给 2 号，x1 冲出去扑防。",
      },
      at: { x1: [15, 20] },
      actions: [
        { type: "pass", from: "5", to: "2" },
        { type: "cut", player: "x1" },
      ],
    },
  ),
};
