import { steps } from "./build";
import type { Play } from "./types";

/** Box-and-one: four defenders in a box zone, and one chases the star wherever he goes. */
export const boxAndOne: Play = {
  termId: "box-and-one",
  summary: {
    en: "Box-and-one: x2, x3, x4 and x5 form a box around the lane, two high and two low, while x1 chases 2, the best scorer, man-to-man. 2 runs along the baseline, under the rim, to the left side and x1 stays on him; when 1 passes to 3 on the left wing, the box shifts toward the ball and x1 still denies 2.",
    zh: "盒子加一：x2、x3、x4、x5 在禁区周围组成方形，两人在上、两人在下；x1 专门人盯人紧跟头号得分手 2 号。2 号沿底线从篮下穿过跑到左侧，x1 一路跟着；1 号传给左侧 45 度的 3 号时，盒子向球的一侧移动，x1 仍然封堵 2 号。",
  },
  assumptions: {
    en: "The box's shift follows the usual zone rules: the high defender on the ball side takes the ball and the low one takes the block. x1 denies 2 rather than just guarding him, as box-and-one chasers usually do.",
    zh: "盒子的移动遵循常见的联防规则：强侧上方的防守人出防持球人，下方的防守人守低位。x1 对 2 号是封堵式防守，而不只是跟防，这是盒子加一中盯人者的通常做法。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: the box, x2 and x3 high and x4 and x5 low; x1 is on 2, the best scorer.",
        zh: "落位：盒子，x2、x3 在上，x4、x5 在下；x1 紧跟头号得分手 2 号。",
      },
      at: {
        "1": [0, 31],
        "2": [18, 22],
        "3": [-18, 22],
        "4": [-22.5, 3],
        "5": [9.5, 7.5],
        x1: [15.5, 24],
        x2: [7, 20],
        x3: [-7, 20],
        x4: [6, 9.5],
        x5: [-6, 9],
      },
      ball: "1",
    },
    {
      caption: {
        en: "2 drops toward the right corner; x1 goes with him.",
        zh: "2 号下沉到右侧底角附近，x1 跟着移动。",
      },
      at: { "2": [20.5, 6], x1: [17.5, 8] },
      actions: [
        { type: "cut", player: "2" },
        { type: "cut", player: "x1" },
      ],
    },
    {
      caption: {
        en: "2 runs along the baseline, under the rim, to the left side; x1 chases him the whole way.",
        zh: "2 号沿底线从篮下穿过跑到左侧，x1 一路紧跟。",
      },
      at: { "2": [-20.5, 9], x1: [-17.5, 10.5] },
      actions: [
        { type: "cut", player: "2", via: [0, 0] },
        { type: "cut", player: "x1", via: [0, 0.5] },
      ],
    },
    {
      caption: {
        en: "1 passes to 3: the box shifts to the ball, and x1 still denies 2.",
        zh: "1 号传给 3 号：盒子向球的一侧移动，x1 仍然封堵 2 号。",
      },
      at: { x3: [-15, 19.5], x2: [0, 19], x5: [-9, 10.5], x4: [3, 8], x1: [-19.5, 12.5] },
      actions: [
        { type: "pass", from: "1", to: "3" },
        { type: "cut", player: "x3" },
        { type: "cut", player: "x2" },
        { type: "cut", player: "x5" },
        { type: "cut", player: "x4" },
        { type: "cut", player: "x1" },
      ],
    },
  ),
};
