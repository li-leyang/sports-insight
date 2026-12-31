import { steps } from "./build";
import type { Play } from "./types";

/** The UCLA cut: pass to the wing, then cut to the rim off a back screen at the high post. */
export const uclaCut: Play = {
  termId: "ucla-cut",
  summary: {
    en: "UCLA cut: 1 passes to 2 on the right wing. 5 steps up to the high post and back screens 1's defender, 1 cuts off 5's shoulder to the rim, 2 passes to him, and 5 pops up to the top.",
    zh: "UCLA 切入：1 号传球给右侧 45 度的 2 号。5 号上提到高位，给 1 号的防守人做背掩护，1 号贴着 5 号的肩膀切向篮下，2 号传给他，5 号随后拉到弧顶。",
  },
  assumptions: {
    en: "Offense only. The cut goes to the ball side of the screen, the textbook version; 1's defender is assumed to have sagged toward the ball after the pass. 5 pops to the top after the cut, so the ball can be reversed if the cut is covered.",
    zh: "只画进攻方。1 号从掩护靠球的一侧切入，这是教科书版本；假设传球后 1 号的防守人向球的方向收缩。5 号在切入后拉到弧顶，切入被防住时可以接球转移。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 up top, 2 and 3 on the wings, 5 at the right elbow, 4 in the left corner.",
        zh: "落位：1 号弧顶，2、3 号在两侧 45 度，5 号在右肘区，4 号在左侧底角。",
      },
      at: { "1": [0, 31], "2": [18, 22], "3": [-18, 22], "4": [-22.5, 3], "5": [8, 19.5] },
      ball: "1",
    },
    {
      caption: { en: "1 passes to 2 on the right wing.", zh: "1 号传给右侧 45 度的 2 号。" },
      actions: [{ type: "pass", from: "1", to: "2" }],
    },
    {
      caption: {
        en: "5 steps up to the high post and back screens 1's defender.",
        zh: "5 号上提到高位，给 1 号的防守人做背掩护。",
      },
      at: { "5": [1, 25] },
      actions: [{ type: "screen", player: "5", toward: [0, 28] }],
    },
    {
      caption: {
        en: "The UCLA cut: 1 runs off 5's shoulder to the rim.",
        zh: "UCLA 切入：1 号贴着 5 号的肩膀切向篮下。",
      },
      at: { "1": [3, 9] },
      actions: [{ type: "cut", player: "1", via: [7, 24] }],
    },
    {
      caption: { en: "2 hits 1 at the rim; 5 pops up to the top.", zh: "2 号传给篮下的 1 号，5 号拉到弧顶。" },
      at: { "5": [0, 30] },
      actions: [
        { type: "pass", from: "2", to: "1" },
        { type: "cut", player: "5" },
      ],
    },
  ),
};
