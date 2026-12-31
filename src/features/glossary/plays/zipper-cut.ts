import { steps } from "./build";
import type { Play } from "./types";

/** The zipper cut: from the block straight up the lane line to the top, off a down screen. */
export const zipperCut: Play = {
  termId: "zipper-cut",
  summary: {
    en: "Zipper cut: 1 dribbles to the right wing while 5 screens down for 2 on the right block. 2 runs straight up the lane line past the screen to the top of the key, 1 passes to him, and 5 seals toward the rim.",
    zh: "拉链切：1 号运球到右侧 45 度，5 号同时给右侧低位的 2 号做下掩护。2 号沿罚球区边线直线上提，绕过掩护跑到弧顶，1 号传给他，5 号向篮下卡位。",
  },
  assumptions: {
    en: "Offense only. The zipper used as an entry, so the offense can start from the top; 2's defender is assumed to trail him up the lane. From the catch, 2 can shoot, drive or start the next action.",
    zh: "只画进攻方。这里把拉链切当作进攻发起方式，让球回到弧顶；假设 2 号的防守人沿禁区在身后追。接球后 2 号可以投篮、突破或发起下一个配合。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 up top, 2 on the right block, 5 at the right elbow, 3 on the left wing, 4 in the left corner.",
        zh: "落位：1 号弧顶，2 号在右侧低位，5 号在右肘区，3 号在左侧 45 度，4 号在左侧底角。",
      },
      at: { "1": [0, 33], "2": [9.5, 6.5], "3": [-18, 22], "4": [-22.5, 3], "5": [8, 19.5] },
      ball: "1",
    },
    {
      caption: {
        en: "1 dribbles to the right wing; 5 comes down and screens for 2.",
        zh: "1 号运球到右侧 45 度，5 号下来给 2 号掩护。",
      },
      at: { "1": [18, 23], "5": [10, 13] },
      actions: [
        { type: "dribble", player: "1", via: [10, 31] },
        { type: "screen", player: "5", toward: [9.5, 9.5] },
      ],
    },
    {
      caption: {
        en: "The zipper: 2 runs straight up the lane line to the top of the key.",
        zh: "拉链切：2 号沿罚球区边线直线上提到弧顶。",
      },
      at: { "2": [1, 30] },
      actions: [{ type: "cut", player: "2", via: [7, 18] }],
    },
    {
      caption: { en: "1 passes to 2 at the top; 5 seals toward the rim.", zh: "1 号传给弧顶的 2 号，5 号向篮下卡位。" },
      at: { "5": [5, 8] },
      actions: [
        { type: "pass", from: "1", to: "2" },
        { type: "cut", player: "5" },
      ],
    },
  ),
};
