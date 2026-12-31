import { steps } from "./build";
import type { Play } from "./types";

/** Denial: the defender stays in the passing lane, a hand in it, wherever his man goes. */
export const deny: Play = {
  termId: "deny",
  summary: {
    en: "Denial: x2 plays in the passing lane between 1 and 2 on the right wing, a hand in the lane. 2 cuts in toward the lane and back out to get open, and x2 stays in the passing lane both times, so 1 cannot get the ball to him and has to swing it to the other side.",
    zh: "封堵接球：x2 站在 1 号和右侧 45 度的 2 号之间的传球路线上，一只手伸进路线。2 号先往禁区方向切、再往外拉想要接球，x2 两次都卡在传球路线上，1 号传不过去，只能把球转到另一侧。",
  },
  assumptions: {
    en: "2 uses a simple V-cut to get open; the backdoor is the usual answer to a hard denial (see the backdoor cut board). Only x2 denies here; x3 on the other side plays off, so the ball can go that way.",
    zh: "2 号用简单的 V 字切想摆脱；面对强硬的封堵，常见的反制是反跑（见“反跑”图示）。这里只有 x2 封堵，另一侧的 x3 防得较松，所以球可以转到那边。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 has the ball up top; x2 is in the passing lane to 2, a hand in it.",
        zh: "落位：1 号弧顶持球；x2 卡在通往 2 号的传球路线上，一只手伸进路线。",
      },
      at: {
        "1": [0, 31],
        "2": [18, 22],
        "3": [-18, 22],
        "4": [-22.5, 3],
        "5": [-9, 7.5],
        x1: [0, 27.5],
        x2: [15, 24.5],
        x3: [-14, 19],
        x4: [-18.5, 6.5],
        x5: [-6, 8.5],
      },
      ball: "1",
    },
    {
      caption: {
        en: "2 cuts in toward the lane; x2 goes with him, still in the lane.",
        zh: "2 号往禁区方向切，x2 跟着移动，仍卡在传球路线上。",
      },
      at: { "2": [14, 15], x2: [11.5, 17.5] },
      actions: [
        { type: "cut", player: "2" },
        { type: "cut", player: "x2" },
      ],
    },
    {
      caption: {
        en: "2 pops back out to the wing; x2 jumps back into the passing lane.",
        zh: "2 号再往外拉回 45 度，x2 迅速回到传球路线上。",
      },
      at: { "2": [19.5, 25], x2: [16, 27] },
      actions: [
        { type: "cut", player: "2" },
        { type: "cut", player: "x2" },
      ],
    },
    {
      caption: {
        en: "1 cannot get it to 2, so he swings it to 3 on the other side.",
        zh: "1 号传不到 2 号，只能把球转给另一侧的 3 号。",
      },
      at: { x3: [-15.5, 20], x2: [12, 20] },
      actions: [
        { type: "pass", from: "1", to: "3" },
        { type: "cut", player: "x3" },
        { type: "cut", player: "x2" },
      ],
    },
  ),
};
