import { steps } from "./build";
import type { Play } from "./types";

/** Floppy: the shooter starts under the rim and picks a single screen on one side or a double on the other. */
export const floppy: Play = {
  termId: "floppy",
  summary: {
    en: "Floppy: 2 starts under the basket. 3 sets a single screen on the left block, and 4 and 5 set a double screen on the right block. 2 reads his defender, runs off the double screen to the right wing, and 1 passes to him for the shot.",
    zh: "Floppy：2 号从篮下出发。3 号在左侧低位单掩护，4、5 号在右侧低位并排双掩护。2 号观察防守人，借双掩护绕到右侧 45 度，1 号传给他投篮。",
  },
  assumptions: {
    en: "Offense only. 2 is assumed to pick the double screen; he could go off the single on the left just as well, and that read is his. The screeners face the lane, where his defender is; after the catch the double screeners can post or reset.",
    zh: "只画进攻方。假设 2 号选择双掩护一侧；他同样可以走左侧的单掩护，选哪边由他判断。掩护人面向禁区（也就是 2 号防守人所在的位置）；接球后双掩护的两人可以要位或重新落位。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 up top, 2 under the basket, 3 near the left block, 4 and 5 together near the right block.",
        zh: "落位：1 号弧顶，2 号在篮下，3 号在左侧低位附近，4、5 号并排在右侧低位附近。",
      },
      at: { "1": [0, 33], "2": [0, 7.5], "3": [-8, 12], "4": [7, 11], "5": [7.5, 15] },
      ball: "1",
    },
    {
      caption: {
        en: "The screens: a single by 3 on the left, a double by 4 and 5 on the right.",
        zh: "掩护到位：左侧 3 号单掩护，右侧 4、5 号双掩护。",
      },
      at: { "3": [-9, 8.5], "4": [8.5, 7], "5": [8.5, 11.2] },
      actions: [
        { type: "screen", player: "3", toward: [-6, 7] },
        { type: "screen", player: "4", toward: [5.5, 7] },
        { type: "screen", player: "5", toward: [5.5, 11.2] },
      ],
    },
    {
      caption: {
        en: "2 picks the double: he runs off 4 and 5 to the right wing.",
        zh: "2 号选择双掩护：借 4、5 号绕到右侧 45 度。",
      },
      at: { "2": [20, 19] },
      actions: [{ type: "cut", player: "2", via: [11, 3] }],
    },
    {
      caption: { en: "1 hits 2 for the catch-and-shoot.", zh: "1 号传给 2 号接球投篮。" },
      actions: [{ type: "pass", from: "1", to: "2" }],
    },
  ),
};
