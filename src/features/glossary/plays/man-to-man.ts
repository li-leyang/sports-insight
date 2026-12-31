import { steps } from "./build";
import type { Play } from "./types";

/** Man-to-man: each defender has his man, and where he stands depends on where the ball is. */
export const manToMan: Play = {
  termId: "man-to-man",
  summary: {
    en: "Man-to-man: each defender guards one player. With the ball up top, x1 pressures it, the defenders one pass away stay close to their men and the ones two passes away sink toward the lane. When 1 passes to 2 on the right wing, every defender moves with the ball: x2 takes the ball, x1 and x5 stay close, and x3 and x4 sink into the lane on the help side.",
    zh: "人盯人：每名防守人负责一名对手。球在弧顶时，x1 贴身防持球人，一传距离的防守人紧跟对位，两传距离的防守人向禁区收缩。1 号传给右侧 45 度的 2 号后，所有防守人随球移动：x2 防持球人，x1、x5 紧贴对位，x3、x4 收缩到弱侧禁区协防。",
  },
  assumptions: {
    en: "The textbook “ball, you, man” positions: every defender sees both the ball and his man, closer to his man the nearer he is to the ball. Real teams differ in how far they sag and whether they deny one pass away.",
    zh: "按教科书的“球-我-人”原则站位：每名防守人同时看到球和自己的对位，离球越近就越贴近对位。各队在收缩幅度、是否封堵一传距离等细节上各有不同。",
  },
  steps: steps(
    {
      caption: {
        en: "Ball up top: x1 pressures it, x2 and x3 stay one pass away, x4 and x5 sink off their men.",
        zh: "球在弧顶：x1 贴防持球人，x2、x3 在一传距离紧跟，x4、x5 离开对位向内收缩。",
      },
      at: {
        "1": [0, 31],
        "2": [18, 22],
        "3": [-18, 22],
        "4": [-22.5, 3],
        "5": [9, 7],
        x1: [0, 27.5],
        x2: [15, 20.5],
        x3: [-15, 20.5],
        x4: [-16, 6.5],
        x5: [6.5, 8.5],
      },
      ball: "1",
    },
    {
      caption: {
        en: "1 passes to 2. Everyone moves with the ball: x2 takes the ball, x1 sinks to the ball side.",
        zh: "1 号传给 2 号。所有人随球移动：x2 上前防持球人，x1 向球的一侧收缩。",
      },
      at: { x2: [15.5, 19.5], x1: [3.5, 26] },
      actions: [
        { type: "pass", from: "1", to: "2" },
        { type: "cut", player: "x2" },
        { type: "cut", player: "x1" },
      ],
    },
    {
      caption: {
        en: "The help side: x3 and x4 sink into the lane; x5 steps to the ball side of 5 in the post.",
        zh: "弱侧协防：x3、x4 收缩到禁区，x5 移到低位 5 号靠球的一侧。",
      },
      at: { x3: [-4, 14], x4: [-6.5, 7], x5: [11.5, 9] },
      actions: [
        { type: "cut", player: "x3" },
        { type: "cut", player: "x4" },
        { type: "cut", player: "x5", via: [9.5, 10.5] },
      ],
    },
    {
      caption: {
        en: "2 swings it back to 1, and the defense moves back: x1 to the ball, x2 off a step, x3 and x4 out of the lane.",
        zh: "2 号把球回传给 1 号，防守随之复位：x1 回防持球人，x2 退半步，x3、x4 移出禁区。",
      },
      at: { x1: [0, 27.5], x2: [15, 20.5], x3: [-15, 20.5], x4: [-16, 6.5], x5: [6.5, 8.5] },
      actions: [
        { type: "pass", from: "2", to: "1" },
        { type: "cut", player: "x1" },
        { type: "cut", player: "x2" },
        { type: "cut", player: "x3" },
        { type: "cut", player: "x4" },
        { type: "cut", player: "x5", via: [9.5, 10.5] },
      ],
    },
  ),
};
