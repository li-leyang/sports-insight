import { steps } from "./build";
import type { Play } from "./types";

/** The stagger: two screens, one after the other, for a shooter coming from the block to the wing. */
export const staggerScreen: Play = {
  termId: "stagger-screen",
  summary: {
    en: "Stagger screen: 4 and 5 set two down screens one after the other on the right side, the first near the block and the second higher up. 2 runs off both from the block to the right wing, and 1 hits him for the shot.",
    zh: "交错掩护（stagger）：4、5 号在右侧一前一后设两道下掩护，第一道靠近低位，第二道更高。2 号从低位连过两道掩护跑到右侧 45 度，1 号传给他投篮。",
  },
  assumptions: {
    en: "Offense only. Both screeners come from the elbows and face the baseline; 2's defender is assumed to trail him, so he runs straight off both. Staggers are also run for a cutter going to the top or the corner.",
    zh: "只画进攻方。两名掩护人都从肘区下来、面向底线；假设 2 号的防守人在身后追，所以他直线连过两道掩护。交错掩护也常用来把人送到弧顶或底角。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 up top, 2 on the right block, 4 and 5 at the elbows, 3 on the left wing.",
        zh: "落位：1 号弧顶，2 号在右侧低位，4、5 号在两侧肘区，3 号在左侧 45 度。",
      },
      at: { "1": [0, 31], "2": [9.5, 6.5], "3": [-18, 22], "4": [8, 19.5], "5": [-8, 19.5] },
      ball: "1",
    },
    {
      caption: {
        en: "Two screens in a row: 4 sets the first one near the block, 5 the second one higher up.",
        zh: "连续两道掩护：4 号在低位附近设第一道，5 号在更高处设第二道。",
      },
      at: { "4": [12.5, 10.5], "5": [16, 16.5] },
      actions: [
        { type: "screen", player: "4", toward: [11.5, 8] },
        { type: "screen", player: "5", toward: [15, 13.5], via: [4, 13] },
      ],
    },
    {
      caption: {
        en: "2 runs off both screens, from the block to the right wing.",
        zh: "2 号连过两道掩护，从低位跑到右侧 45 度。",
      },
      at: { "2": [20, 24] },
      actions: [{ type: "cut", player: "2", via: [19, 9] }],
    },
    {
      caption: { en: "1 hits 2 for the shot.", zh: "1 号传给 2 号投篮。" },
      actions: [{ type: "pass", from: "1", to: "2" }],
    },
  ),
};
