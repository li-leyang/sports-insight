import { HIGH_PNR, HIGH_PNR_SETUP, steps } from "./build";
import type { Play } from "./types";

/** The blitz: both defenders trap the ball handler off the screen; the weak side rotates behind it. */
export const blitz: Play = {
  termId: "blitz",
  summary: {
    en: "Blitz: on 5's screen, x5 and x1 both jump 1 to trap him and get the ball out of his hands. Behind the trap the weak side rotates: x3 leaves the corner to take the rolling 5, and x4 drops to split 4 and 3.",
    zh: "包夹（blitz）：5 号掩护时，x5 和 x1 一起扑向 1 号夹击，逼他出球。包夹身后弱侧轮转：x3 离开底角接防顺下的 5 号，x4 下沉兼顾 4 号和 3 号。",
  },
  assumptions: {
    en: "A high ball screen for a right-handed guard. The trap is set above the arc. The rotation shown is one common scheme: the weak-side corner defender (x3) takes the roller and the wing defender (x4) zones up between two shooters. Teams rotate differently.",
    zh: "假设对右手持球人的弧顶高位挡拆，包夹发生在三分线外。图中是一种常见的轮转：弱侧底角的防守人 x3 接防顺下者，45 度的 x4 在两名射手之间区域防守。各队轮转方式不同。",
  },
  steps: steps(
    { caption: HIGH_PNR_SETUP, at: HIGH_PNR, ball: "1" },
    {
      caption: { en: "5 screens x1; x5 comes up to the level of the screen.", zh: "5 号掩护 x1，x5 上提到掩护高度。" },
      at: { "5": [3.5, 30.5], x5: [5.5, 27] },
      actions: [
        { type: "screen", player: "5", on: "x1" },
        { type: "cut", player: "x5" },
      ],
    },
    {
      caption: {
        en: "The blitz: x5 and x1 both jump 1 as he comes off the screen, trapping him above the arc.",
        zh: "包夹：1 号借掩护出来时，x5 和 x1 一起扑上，在三分线外夹住他。",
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
        en: "Behind the trap: 5 rolls, x3 leaves the corner to take him, and x4 drops between 4 and 3.",
        zh: "包夹身后：5 号顺下，x3 离开底角接防他，x4 下沉到 4 号和 3 号之间。",
      },
      at: { "5": [1.5, 16], x3: [-1, 12.5], x4: [-17, 13] },
      actions: [
        { type: "cut", player: "5", via: [3.5, 24] },
        { type: "cut", player: "x3" },
        { type: "cut", player: "x4" },
      ],
    },
  ),
};
