import type { Play } from "./types";

/** Switching a high ball screen: x5 takes 1, x1 takes the rolling 5, and the offense looks for the mismatch. */
export const switchPlay: Play = {
  termId: "switch",
  summary: {
    en: "Switch: on 5's screen for 1, the two defenders trade men. x5 steps out onto 1 and x1 picks up the rolling 5, which leaves a big on the guard and a guard on the big; 5 then seals the smaller x1 inside.",
    zh: "换防：5 号为 1 号掩护时，两名防守人交换对位。x5 上前防 1 号，x1 接防顺下的 5 号，形成大防小、小防大的错位；5 号随后在内线卡住矮个子 x1。",
  },
  assumptions: {
    en: "A high ball screen for a right-handed guard, switched at the level of the screen. x1 is a step late and picks up the roller from behind, the case the offense hopes for; a well-timed switch gets x1 to the basket side, or fronting. The weak side stays home here; many teams would send help to the post.",
    zh: "假设对右手持球人的弧顶高位挡拆，在掩护的高度换防。x1 慢了半步，只能从身后接防顺下者，这正是进攻方想要的；换得及时的话，x1 能抢到靠篮筐一侧或绕前防守。这里弱侧不动；实战中很多球队会派人协防低位。",
  },
  steps: [
    {
      caption: {
        en: "Setup: 1 has the ball up top, 5 at the right elbow; each defender is between his man and the rim.",
        zh: "落位：1 号弧顶持球，5 号在右肘区；每名防守人站在对位球员和篮筐之间。",
      },
      players: [
        { id: "1", at: [0, 33], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [8, 19.5] },
        { id: "x1", at: [0, 29.5] },
        { id: "x2", at: [19.5, 5.5] },
        { id: "x3", at: [-18.5, 6.5] },
        { id: "x4", at: [-14.5, 20] },
        { id: "x5", at: [5, 16.5] },
      ],
      actions: [],
    },
    {
      caption: {
        en: "5 screens x1. x5 comes up to the level of the screen, ready to switch.",
        zh: "5 号掩护 x1，x5 上提到掩护的高度，准备换防。",
      },
      players: [
        { id: "1", at: [0, 33], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [3.5, 30.5] },
        { id: "x1", at: [0, 29.5] },
        { id: "x2", at: [19.5, 5.5] },
        { id: "x3", at: [-18.5, 6.5] },
        { id: "x4", at: [-14.5, 20] },
        { id: "x5", at: [5.5, 27] },
      ],
      actions: [
        { type: "screen", player: "5", on: "x1" },
        { type: "cut", player: "x5" },
      ],
    },
    {
      caption: {
        en: "The switch: x5 steps out and takes 1; x1 comes off the screen and picks up 5 on the roll, from behind.",
        zh: "换防：x5 上前接防 1 号；x1 绕出掩护，从身后接防顺下的 5 号。",
      },
      players: [
        { id: "1", at: [8, 30], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [3, 22] },
        { id: "x1", at: [1, 25.5] },
        { id: "x2", at: [19.5, 5.5] },
        { id: "x3", at: [-18.5, 6.5] },
        { id: "x4", at: [-14.5, 20] },
        { id: "x5", at: [7, 26.5] },
      ],
      actions: [
        { type: "dribble", player: "1", via: [5, 34.5] },
        { type: "cut", player: "5" },
        { type: "cut", player: "x5" },
        { type: "cut", player: "x1" },
      ],
    },
    {
      caption: {
        en: "Now a big guards 1 and a guard guards 5. 5 seals the smaller x1 behind him on the block; 1 can feed him or attack x5.",
        zh: "错位：大个子防 1 号，后卫防 5 号。5 号在低位把矮个子 x1 卡在身后，1 号可以喂球内线，也可以单打 x5。",
      },
      players: [
        { id: "1", at: [8, 30], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [6, 9.5] },
        { id: "x1", at: [6.5, 13] },
        { id: "x2", at: [19.5, 5.5] },
        { id: "x3", at: [-18.5, 6.5] },
        { id: "x4", at: [-14.5, 20] },
        { id: "x5", at: [7, 26.5] },
      ],
      actions: [
        { type: "cut", player: "5", via: [3.5, 13.5] },
        { type: "cut", player: "x1" },
      ],
    },
  ],
};
