import { HIGH_PNR, steps } from "./build";
import type { Play } from "./types";

/** The short roll against a blitz: the screener catches at the free-throw line and plays 4-on-3. */
export const shortRoll: Play = {
  termId: "short-roll",
  summary: {
    en: "Short roll: the defense traps 1 off 5's screen, so 5 rolls only to the free-throw line and 1 passes over the trap to him. With two defenders on 1, it is 4-on-3: x4 steps up to stop 5, and 5 drops it off to 4 at the rim.",
    zh: "短顺下：防守在 5 号掩护后包夹 1 号，5 号只顺下到罚球线，1 号越过包夹传给他。两人夹 1 号，场上形成四打三：x4 上前堵 5 号，5 号把球分给篮下的 4 号。",
  },
  assumptions: {
    en: "Against a blitz on a high ball screen for a right-handed guard. 4 waits in the left dunker spot; the help that steps up to 5 is x4, the nearest defender to the middle. Another common read is the kick to the weak-side corner.",
    zh: "假设对右手持球人的弧顶高位挡拆，防守包夹（blitz）。4 号在左侧底线附近等候；上前堵 5 号的是离中路最近的 x4。另一种常见选择是分给弱侧底角。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 up top, 5 at the right elbow, 4 in the left dunker spot, 2 and 3 in the corners.",
        zh: "落位：1 号弧顶，5 号在右肘区，4 号在左侧底线附近，2、3 号在底角。",
      },
      at: { ...HIGH_PNR, "4": [-9, 4.5], x4: [-6, 7.5] },
      ball: "1",
    },
    {
      caption: { en: "5 screens x1; x5 comes up with him.", zh: "5 号掩护 x1，x5 跟着上提。" },
      at: { "5": [3.5, 30.5], x5: [5.5, 27] },
      actions: [
        { type: "screen", player: "5", on: "x1" },
        { type: "cut", player: "x5" },
      ],
    },
    {
      caption: {
        en: "The blitz: x5 and x1 both jump 1 as he comes off the screen.",
        zh: "包夹：1 号借掩护出来时，x5 和 x1 一起扑上去夹击。",
      },
      at: { "1": [8.5, 32], x5: [8.5, 28.5], x1: [5.5, 34.5] },
      actions: [
        { type: "dribble", player: "1", via: [5, 35] },
        { type: "cut", player: "x5" },
        { type: "cut", player: "x1", via: [2.5, 34.5] },
      ],
    },
    {
      caption: {
        en: "5 rolls only to the free-throw line, the short roll, and 1 passes over the trap to him.",
        zh: "5 号只顺下到罚球线附近（短顺下），1 号越过包夹传给他。",
      },
      at: { "5": [1, 21] },
      actions: [
        { type: "cut", player: "5" },
        { type: "pass", from: "1", to: "5" },
      ],
    },
    {
      caption: {
        en: "4-on-3: x4 steps up to stop 5, so 5 drops it to 4 at the rim.",
        zh: "四打三：x4 上前堵 5 号，5 号把球分给篮下的 4 号。",
      },
      at: { x4: [-1.5, 15], "4": [-4, 6] },
      actions: [
        { type: "cut", player: "x4" },
        { type: "cut", player: "4" },
        { type: "pass", from: "5", to: "4" },
      ],
    },
  ),
};
