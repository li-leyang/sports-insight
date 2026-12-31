import { steps } from "./build";
import type { Play } from "./types";

/** Fronting: the post defender plays between his man and the ball, with help behind for the lob. */
export const frontThePost: Play = {
  termId: "front-the-post",
  summary: {
    en: "Fronting the post: 5 posts on the right block. When 1 passes to 2 on the right wing, x5 steps around in front of 5, between him and the ball, so 2 cannot throw it in, and x4 sinks into the lane behind 5 to take away the lob. 2 has to swing it back out to 1.",
    zh: "绕前防守：5 号在右侧低位要位。1 号传给右侧 45 度的 2 号时，x5 绕到 5 号身前，站在他和球之间，让 2 号无法传球入内；x4 收缩到 5 号身后的禁区，防止高吊。2 号只能把球回传给 1 号。",
  },
  assumptions: {
    en: "x5 steps around on the high side, the usual way when the ball goes to the wing; he can also go around on the baseline side. The lob help from the weak side is what makes fronting safe, so x4 is shown sinking with it.",
    zh: "x5 从上方绕前，这是球传到 45 度时的常见做法；也可以从底线一侧绕。来自弱侧的防高吊协防是绕前防守的保障，所以图中 x4 同步收缩。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 has the ball up top, 5 posts on the right block with x5 on his high side.",
        zh: "落位：1 号弧顶持球，5 号在右侧低位要位，x5 在他上方一侧。",
      },
      at: {
        "1": [0, 31],
        "2": [18, 22],
        "3": [-18, 22],
        "4": [-22.5, 3],
        "5": [10.5, 8],
        x1: [0, 27.5],
        x2: [15.5, 20.5],
        x3: [-14, 18],
        x4: [-17, 6],
        x5: [8.5, 10],
      },
      ball: "1",
    },
    {
      caption: {
        en: "1 passes to 2; x5 steps around in front of 5, between him and the ball.",
        zh: "1 号传给 2 号，x5 绕到 5 号身前，站在他和球之间。",
      },
      at: { x5: [12, 11.2], x2: [15.5, 19.5], x1: [3.5, 26] },
      actions: [
        { type: "pass", from: "1", to: "2" },
        { type: "cut", player: "x5", via: [10, 12] },
        { type: "cut", player: "x2" },
        { type: "cut", player: "x1" },
      ],
      facing: { "5": 150 },
    },
    {
      caption: {
        en: "x4 sinks into the lane behind 5 to take away the lob; x3 sinks too.",
        zh: "x4 收缩到 5 号身后的禁区防高吊，x3 也同步收缩。",
      },
      at: { x4: [3, 7], x3: [-6, 14] },
      actions: [
        { type: "cut", player: "x4" },
        { type: "cut", player: "x3" },
      ],
      facing: { "5": 150 },
    },
    {
      caption: {
        en: "The entry is not there, so 2 swings it back out to 1.",
        zh: "传不进去，2 号只能把球回传给 1 号。",
      },
      actions: [{ type: "pass", from: "2", to: "1" }],
    },
  ),
};
