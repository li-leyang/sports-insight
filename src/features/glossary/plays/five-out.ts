import { steps } from "./build";
import type { Play } from "./types";

/** Five-out: everyone outside the arc, then pass, cut through the empty lane and fill. */
export const fiveOut: Play = {
  termId: "five-out",
  summary: {
    en: "Five-out: all five players stand outside the three-point line, so the lane is empty. 1 passes to 2 on the right wing and cuts straight through the lane to the rim, then on to the left corner, while 3 and 5 move up one spot each to fill behind him.",
    zh: "五外站位：五名球员都站在三分线外，禁区空出来。1 号传给右侧 45 度的 2 号，随即直线切过禁区到篮下，再跑到左侧底角，3 号和 5 号各上提一个位置补位。",
  },
  assumptions: {
    en: "Offense only. The basic pass, cut and fill of a five-out motion; if 1 is open on the cut, 2 hits him. The spots shown (top, wings, corners) are the textbook ones.",
    zh: "只画进攻方。这是五外移动进攻最基本的“传、切、补”；1 号切入时有空位，2 号就直接传给他。图中的位置（弧顶、两侧 45 度、两侧底角）是教科书站位。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: five out. 1 up top, 2 and 3 on the wings, 4 and 5 in the corners; the lane is empty.",
        zh: "落位：五外。1 号弧顶，2、3 号在两侧 45 度，4、5 号在底角；禁区是空的。",
      },
      at: { "1": [0, 31], "2": [19, 20], "3": [-19, 20], "4": [22.5, 3], "5": [-22.5, 3] },
      ball: "1",
    },
    {
      caption: { en: "1 passes to 2 on the right wing.", zh: "1 号传给右侧 45 度的 2 号。" },
      actions: [{ type: "pass", from: "1", to: "2" }],
    },
    {
      caption: { en: "1 cuts straight through the empty lane to the rim.", zh: "1 号直线切过空着的禁区，直到篮下。" },
      at: { "1": [2, 8] },
      actions: [{ type: "cut", player: "1" }],
    },
    {
      caption: {
        en: "1 keeps going to the left corner; 3 fills the top and 5 the left wing.",
        zh: "1 号继续跑到左侧底角，3 号补到弧顶，5 号补到左侧 45 度。",
      },
      at: { "1": [-22.5, 3.5], "3": [0, 31], "5": [-19, 20] },
      actions: [
        { type: "cut", player: "1", via: [-8, 3] },
        { type: "cut", player: "3", via: [-11, 29] },
        { type: "cut", player: "5", via: [-22, 12] },
      ],
    },
  ),
};
