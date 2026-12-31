import type { Play } from "./types";

/** The textbook high (middle) pick-and-roll: 5 screens for 1 at the top, 1 drives right, 5 rolls to the rim. */
export const pickAndRoll: Play = {
  termId: "pick-and-roll",
  summary: {
    en: "Pick-and-roll: 5 comes up and screens for 1 at the top, 1 dribbles right off the screen, 5 rolls to the rim and 1 passes to him for a layup.",
    zh: "挡拆：5 号上提到弧顶为 1 号掩护，1 号借掩护向右运球，5 号顺下篮下，1 号传球给他上篮。",
  },
  assumptions: {
    en: "Offense only, as in a playbook. A high ball screen for a right-handed guard; 2 and 3 in the corners, 4 on the left wing. The pass to the roller is one option: 1 can also shoot or kick out.",
    zh: "按战术板惯例只画进攻方。假设持球人是右手球员，在弧顶用高位挡拆；2、3 号在底角，4 号在左侧 45 度。传给顺下者只是选择之一，持球人也可以自己投或分球。",
  },
  steps: [
    {
      caption: {
        en: "Setup: 1 has the ball up top, 5 at the right elbow; 2, 3 and 4 spread the floor.",
        zh: "落位：1 号弧顶持球，5 号在右肘区，2、3、4 号拉开空间。",
      },
      players: [
        { id: "1", at: [0, 33], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [8, 19.5] },
      ],
      actions: [],
    },
    {
      caption: {
        en: "5 comes up and sets a ball screen on the right side of 1's defender.",
        zh: "5 号上提，在 1 号防守人的右侧设持球掩护。",
      },
      players: [
        { id: "1", at: [0, 33], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [3.5, 30.5] },
      ],
      actions: [{ type: "screen", player: "5", toward: [0, 29.5] }],
    },
    {
      caption: {
        en: "1 dribbles right, shoulder to shoulder off the screen; 5 turns and rolls to the rim.",
        zh: "1 号贴着掩护向右运球突破，5 号转身顺下篮下。",
      },
      players: [
        { id: "1", at: [8.5, 26], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [1.5, 12] },
      ],
      actions: [
        { type: "dribble", player: "1", via: [5.5, 34] },
        { type: "cut", player: "5", via: [4, 23] },
      ],
    },
    {
      caption: {
        en: "1 hits 5 on the roll for a layup or dunk.",
        zh: "1 号传给顺下的 5 号，上篮或扣篮。",
      },
      players: [
        { id: "1", at: [8.5, 26] },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [1, 8.5], ball: true },
      ],
      actions: [
        { type: "cut", player: "5" },
        { type: "pass", from: "1", to: "5" },
      ],
    },
  ],
};
