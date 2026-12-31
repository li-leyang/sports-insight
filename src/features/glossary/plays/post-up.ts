import { steps } from "./build";
import type { Play } from "./types";

/** A post-up: the big seals his man on the block, catches with his back to the basket and scores with a drop step. */
export const postUp: Play = {
  termId: "post-up",
  summary: {
    en: "Post-up: 5 posts on the right block with his back to the basket and x5 behind him. 1 passes to 2 on the right wing, 2 throws it into 5, and 5 drop-steps past x5 toward the baseline for a short hook at the rim.",
    zh: "背身单打：5 号背对篮筐在右侧低位要位，x5 在他身后。1 号传给右侧 45 度的 2 号，2 号把球传给 5 号，5 号从底线一侧后撤步甩开 x5，篮下勾手。",
  },
  assumptions: {
    en: "x5 is assumed to play behind 5, so the entry from the wing is open; the other defenders sag but do not double. The drop step to the baseline is one move; a spin to the middle or a fadeaway are as common.",
    zh: "假设 x5 在 5 号身后防守，所以从 45 度传球入内的路线是通的；其他防守人收缩但不包夹。走底线的后撤步只是一种动作，转身走中路或后仰跳投同样常见。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 5 posts on the right block, back to the basket, x5 behind him; 1 has the ball up top.",
        zh: "落位：5 号背对篮筐在右侧低位要位，x5 在他身后；1 号弧顶持球。",
      },
      at: {
        "1": [0, 31],
        "2": [18, 22],
        "3": [-18, 22],
        "4": [-22.5, 3],
        "5": [10.5, 9],
        x1: [0, 27.5],
        x2: [15.5, 19.5],
        x3: [-13, 17],
        x4: [-17.5, 5.5],
        x5: [7.7, 8],
      },
      ball: "1",
    },
    {
      caption: {
        en: "1 passes to 2 on the right wing; the defense sags toward the ball.",
        zh: "1 号传给右侧 45 度的 2 号，防守向球的一侧收缩。",
      },
      at: { x1: [4, 25], x3: [-8, 14] },
      actions: [
        { type: "pass", from: "1", to: "2" },
        { type: "cut", player: "x1" },
        { type: "cut", player: "x3" },
      ],
      facing: { "5": 150 },
    },
    {
      caption: {
        en: "2 throws it into the post; 5 catches with his back to the basket.",
        zh: "2 号传球入内，5 号背对篮筐接球。",
      },
      actions: [{ type: "pass", from: "2", to: "5" }],
      facing: { "5": 150 },
    },
    {
      caption: {
        en: "5 drop-steps past x5 toward the baseline and finishes with a short hook.",
        zh: "5 号从底线一侧后撤步甩开 x5，篮下勾手。",
      },
      at: { "5": [4, 6.5], x5: [6.5, 9] },
      actions: [
        { type: "dribble", player: "5", via: [9, 4.5] },
        { type: "cut", player: "x5" },
      ],
    },
  ),
};
