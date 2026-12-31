import { steps } from "./build";
import type { Play } from "./types";

/** The pin-down: a big screens down toward the baseline and the shooter comes up to the wing. */
export const pinDown: Play = {
  termId: "pin-down",
  summary: {
    en: "Pin-down: 2 starts on the right block. 4 comes down from the elbow and screens facing the baseline, 2 runs up off the screen to the right wing, and 1 passes to him for the catch-and-shoot.",
    zh: "下掩护（pin-down）：2 号从右侧低位出发。4 号从肘区下来、面向底线掩护，2 号借掩护跑到右侧 45 度，1 号传给他接球投篮。",
  },
  assumptions: {
    en: "Offense only. 2 makes the straight cut to the wing, the read when his defender trails; he would curl to the lane if the defender trails tight, or fade to the corner if the defender cheats under. 4 then seals toward the lane.",
    zh: "只画进攻方。2 号直线跑到 45 度，这是防守人在身后追时的选择；如果防守人紧贴追，他会弧线内切（curl）；如果防守人抄近路从掩护下方绕，他会退到底角（fade）。4 号掩护后向禁区卡位。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 up top, 2 on the right block, 4 at the right elbow, 5 on the left block, 3 on the left wing.",
        zh: "落位：1 号弧顶，2 号在右侧低位，4 号在右肘区，5 号在左侧低位，3 号在左侧 45 度。",
      },
      at: { "1": [0, 31], "2": [9.5, 7], "3": [-18, 22], "4": [8.5, 19.5], "5": [-9, 7.5] },
      ball: "1",
    },
    {
      caption: {
        en: "4 comes down and screens facing the baseline: the pin-down.",
        zh: "4 号下来，面向底线掩护：下掩护。",
      },
      at: { "4": [12, 11.5] },
      actions: [{ type: "screen", player: "4", toward: [11, 8.5] }],
    },
    {
      caption: { en: "2 runs up off the screen to the right wing.", zh: "2 号借掩护跑到右侧 45 度。" },
      at: { "2": [19, 21], "4": [8, 10] },
      actions: [
        { type: "cut", player: "2", via: [16.5, 8] },
        { type: "cut", player: "4" },
      ],
    },
    {
      caption: { en: "1 hits 2 for the catch-and-shoot.", zh: "1 号传给 2 号接球投篮。" },
      actions: [{ type: "pass", from: "1", to: "2" }],
    },
  ),
};
