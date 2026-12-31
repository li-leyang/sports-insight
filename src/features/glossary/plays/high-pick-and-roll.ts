import { steps } from "./build";
import type { Play } from "./types";

/** The high pick-and-roll: the screen set two or three steps above the arc, with both sides of the floor open. */
export const highPickAndRoll: Play = {
  termId: "high-pick-and-roll",
  summary: {
    en: "High pick-and-roll: 5 sets the screen well above the arc at the top of the key, so 1 can go either way; he goes right, 5 rolls the length of the lane, and the weak side is spread for a kick-out.",
    zh: "高位挡拆：5 号在弧顶三分线外较高的位置掩护，1 号左右都能走；他向右突破，5 号从高位一路顺下，弱侧拉开等待分球。",
  },
  assumptions: {
    en: "Offense only. 5 screens about three steps beyond the arc, in the middle, so 1 has both directions; he takes the right. 2 and 3 in the corners, 4 on the left wing. The last read shown is the kick to the weak-side corner when the low man steps in to stop the roll.",
    zh: "只画进攻方。5 号在弧顶正中、三分线外约三步处掩护，1 号左右都能走，这里走右侧。2、3 号在底角，4 号在左侧 45 度。最后一步展示的是：弱侧底线防守人上前堵顺下者时，分球到弱侧底角。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 brings it up to the top; 5 trails him; 2 and 3 in the corners, 4 on the left wing.",
        zh: "落位：1 号运球到弧顶，5 号跟在后面；2、3 号在底角，4 号在左侧 45 度。",
      },
      at: { "1": [0, 38], "2": [22.5, 3], "3": [-22.5, 3], "4": [-18, 23], "5": [7, 33] },
      ball: "1",
    },
    {
      caption: {
        en: "5 screens high, well above the arc: both sides of the floor are open to 1.",
        zh: "5 号在三分线外很高的位置掩护，1 号两侧都有空间。",
      },
      at: { "5": [3.5, 35.5] },
      actions: [{ type: "screen", player: "5", toward: [0, 34.5] }],
    },
    {
      caption: {
        en: "1 goes right off the screen and downhill; 5 rolls the length of the lane.",
        zh: "1 号向右借掩护向篮下突破，5 号从高位一路顺下。",
      },
      at: { "1": [8, 24], "5": [1, 12] },
      actions: [
        { type: "dribble", player: "1", via: [6, 38] },
        { type: "cut", player: "5", via: [3.5, 25] },
      ],
    },
    {
      caption: {
        en: "If the weak side drops in to stop the roll, 1 skips it to 3 in the left corner.",
        zh: "如果弱侧收缩去堵顺下者，1 号转移给左侧底角的 3 号。",
      },
      actions: [{ type: "pass", from: "1", to: "3" }],
    },
  ),
};
