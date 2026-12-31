import { steps } from "./build";
import type { Play } from "./types";

/** Help and rotate: a big leaves his man to stop a baseline drive, and the weak side rotates behind him. */
export const helpDefense: Play = {
  termId: "help-defense",
  summary: {
    en: "Help defense: 2 beats x2 along the baseline. x5 leaves 5 to step in front of the drive, 5 dives to the rim, and x4 rotates across from the weak side to pick him up while x3 sinks to guard both 3 and 4. With nothing open, 2 passes back out to 1.",
    zh: "协防：2 号沿底线突破甩开 x2。x5 离开 5 号上前堵住突破路线，5 号顺下篮下，弱侧的 x4 横移补防 5 号，x3 收缩到 3 号和 4 号之间同时照看两人。没有空位，2 号只能回传给 1 号。",
  },
  assumptions: {
    en: "The common textbook rotation: the big helps, the weak-side low defender takes the big, and the weak-side wing defender splits the two shooters behind him. Teams that do not want their big to help send the low man instead (see the low man board).",
    zh: "按最常见的教科书轮转：内线协防，弱侧底线防守人补防内线，弱侧 45 度的防守人在两名射手之间兼顾。不想让内线离开篮下的球队会改由底线协防人上前（见“弱侧底线协防人”图示）。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 2 has the ball on the right wing, 5 at the right elbow; each defender is with his man.",
        zh: "落位：2 号在右侧 45 度持球，5 号在右肘区；每名防守人跟着自己的对位。",
      },
      at: {
        "1": [0, 31],
        "2": [18, 22],
        "3": [-18, 22],
        "4": [-22.5, 3],
        "5": [8, 19.5],
        x1: [2.5, 27],
        x2: [15.5, 19.5],
        x3: [-9, 16],
        x4: [-14, 6],
        x5: [5.5, 16.5],
      },
      ball: "2",
    },
    {
      caption: {
        en: "2 beats x2 along the baseline; x5 leaves 5 and steps in front of the drive: the help.",
        zh: "2 号沿底线突破甩开 x2；x5 离开 5 号，上前堵住突破路线：协防。",
      },
      at: { "2": [13, 6], x2: [16, 11], x5: [9.5, 4.5] },
      actions: [
        { type: "dribble", player: "2", via: [19, 12] },
        { type: "cut", player: "x2" },
        { type: "cut", player: "x5" },
      ],
    },
    {
      caption: {
        en: "The rotation: 5 dives to the rim, x4 comes across to take him, x3 sinks between 3 and 4.",
        zh: "轮转：5 号顺下，x4 横移补防他，x3 收缩到 3 号和 4 号之间。",
      },
      at: { "5": [2.5, 10], x4: [-0.5, 8], x3: [-14.5, 13] },
      actions: [
        { type: "cut", player: "5" },
        { type: "cut", player: "x4" },
        { type: "cut", player: "x3" },
      ],
    },
    {
      caption: { en: "Nothing is open, so 2 passes back out to 1.", zh: "没有空位，2 号只能回传给 1 号。" },
      actions: [{ type: "pass", from: "2", to: "1" }],
    },
  ),
};
