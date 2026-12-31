import type { Play } from "./types";

/** ICE (down) against a side pick-and-roll: x1 takes the screen away, x5 waits low, 1 is sent to the baseline. */
export const ice: Play = {
  termId: "ice",
  summary: {
    en: "ICE: 5 comes to screen for 1 on the right wing, but x1 jumps to the top side so 1 can't use it, and x5 drops low on the baseline side. 1 is pushed toward the baseline into x5, x3 tags the rolling 5, and 1 has to back out.",
    zh: "ICE 防守：5 号上来为右侧 45 度的 1 号掩护，x1 抢到上方一侧让 1 号用不上掩护，x5 在底线一侧低位等候。1 号被逼向底线撞上 x5，x3 协防顺下的 5 号，1 号只能退出来重新组织。",
  },
  assumptions: {
    en: "A side ball screen on the right wing, set on the middle side, with the ball-side corner empty. x5 waits a few steps below the screen, toward the sideline; how low he sits varies. The low man who tags the roller is the weak-side corner defender (x3).",
    zh: "假设右侧 45 度的侧翼挡拆，掩护设在靠中路的一侧，强侧底角无人。x5 在掩护下方几步、偏边线一侧等候，具体多低各队不同。协防顺下者的是弱侧底角的防守人 x3。",
  },
  steps: [
    {
      caption: {
        en: "Setup: 1 has the ball on the right wing, the right corner is empty, 5 is on the right block.",
        zh: "落位：1 号在右侧 45 度持球，右侧底角无人，5 号在右侧低位。",
      },
      players: [
        { id: "1", at: [19, 24], ball: true },
        { id: "2", at: [-18, 23] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-8, 31] },
        { id: "5", at: [9, 9] },
        { id: "x1", at: [16.5, 21.5] },
        { id: "x2", at: [-14.5, 19.5] },
        { id: "x3", at: [-18.5, 6.5] },
        { id: "x4", at: [-5.5, 27.5] },
        { id: "x5", at: [6.5, 7.5] },
      ],
      actions: [],
    },
    {
      caption: {
        en: "5 comes up to screen on the middle side. x1 calls ICE and jumps to the top, between 1 and the screen; x5 drops low.",
        zh: "5 号上来在靠中路一侧掩护。x1 喊 ICE，抢到上方，卡在 1 号和掩护之间；x5 在低位等候。",
      },
      players: [
        { id: "1", at: [19, 24], ball: true },
        { id: "2", at: [-18, 23] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-8, 31] },
        { id: "5", at: [13.5, 28] },
        { id: "x1", at: [16.5, 26.5] },
        { id: "x2", at: [-14.5, 19.5] },
        { id: "x3", at: [-18.5, 6.5] },
        { id: "x4", at: [-5.5, 27.5] },
        { id: "x5", at: [13, 15.5] },
      ],
      actions: [
        { type: "screen", player: "5", on: "x1", via: [12, 18] },
        { type: "cut", player: "x1", via: [16, 24] },
        { type: "cut", player: "x5" },
      ],
    },
    {
      caption: {
        en: "1 can't use the screen and is sent down the sideline into x5, with x1 on his top hip. 5 rolls; x3 tags him.",
        zh: "1 号用不上掩护，被逼沿边线下底，撞上 x5，x1 贴住他的上方。5 号顺下，x3 上前协防。",
      },
      players: [
        { id: "1", at: [19.5, 14], ball: true },
        { id: "2", at: [-18, 23] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-8, 31] },
        { id: "5", at: [5, 14] },
        { id: "x1", at: [17, 17.5] },
        { id: "x2", at: [-15, 13] },
        { id: "x3", at: [1, 11] },
        { id: "x4", at: [-5.5, 27.5] },
        { id: "x5", at: [16, 11.5] },
      ],
      actions: [
        { type: "dribble", player: "1", via: [21, 19] },
        { type: "cut", player: "x1" },
        { type: "cut", player: "x5" },
        { type: "cut", player: "5", via: [9, 21] },
        { type: "cut", player: "x3" },
        { type: "cut", player: "x2" },
      ],
    },
    {
      caption: {
        en: "Pinned near the baseline, 1 backs out. x5 gets back to 5 and x3 and x2 return: the screen was never used.",
        zh: "1 号被困在底线附近，只能运球退出。x5 回到 5 号身边，x3、x2 回位：这次掩护根本没用上。",
      },
      players: [
        { id: "1", at: [20.5, 21], ball: true },
        { id: "2", at: [-18, 23] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-8, 31] },
        { id: "5", at: [5, 14] },
        { id: "x1", at: [17.7, 18.9] },
        { id: "x2", at: [-14.5, 19.5] },
        { id: "x3", at: [-18.5, 6.5] },
        { id: "x4", at: [-5.5, 27.5] },
        { id: "x5", at: [3.5, 10.5] },
      ],
      actions: [
        { type: "dribble", player: "1" },
        { type: "cut", player: "x1" },
        { type: "cut", player: "x5", via: [10, 9] },
        { type: "cut", player: "x3" },
        { type: "cut", player: "x2" },
      ],
    },
  ],
};
