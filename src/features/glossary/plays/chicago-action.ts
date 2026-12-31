import { steps } from "./build";
import type { Play } from "./types";

/** Chicago: a pin-down straight into a dribble handoff, so the shooter comes off two actions at speed. */
export const chicagoAction: Play = {
  termId: "chicago-action",
  summary: {
    en: "Chicago action: 4 sets a pin-down for 2 on the right block while 5 dribbles to the right slot. 2 runs off the pin-down and straight into a handoff from 5, who screens his defender, then 2 drives toward the middle and 5 rolls.",
    zh: "芝加哥战术：4 号给右侧低位的 2 号做下掩护，5 号同时运球到右侧弧顶。2 号借下掩护跑出，直接接 5 号的手递手，5 号挡住他的防守人；随后 2 号向中路突破，5 号顺下。",
  },
  assumptions: {
    en: "Offense only. 2 goes straight from the pin-down into the handoff without stopping, the point of the action; the handoff is at the right slot and drawn as a short pass. 2 could also pull up for three off the handoff.",
    zh: "只画进攻方。2 号从下掩护直接接手递手，中间不停，这正是这个战术的要点；手递手在右侧弧顶附近，图中画成一次短传。2 号接手递手后也可以直接急停投三分。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 5 has the ball up top, 2 on the right block, 4 at the right elbow, 1 on the left wing, 3 in the left corner.",
        zh: "落位：5 号弧顶持球，2 号在右侧低位，4 号在右肘区，1 号在左侧 45 度，3 号在左侧底角。",
      },
      at: { "1": [-18, 22], "2": [9.5, 7], "3": [-22.5, 3], "4": [8.5, 19.5], "5": [0, 32] },
      ball: "5",
    },
    {
      caption: {
        en: "4 screens down for 2; 5 dribbles to the right slot.",
        zh: "4 号给 2 号做下掩护，5 号运球到右侧弧顶。",
      },
      at: { "4": [12, 11.5], "5": [8, 28.5] },
      actions: [
        { type: "screen", player: "4", toward: [11, 8.5] },
        { type: "dribble", player: "5" },
      ],
    },
    {
      caption: {
        en: "2 runs off the pin-down, up toward 5; 4 seals toward the lane.",
        zh: "2 号借下掩护向 5 号跑去，4 号向禁区卡位。",
      },
      at: { "2": [15, 22], "4": [8, 10] },
      actions: [
        { type: "cut", player: "2", via: [16.5, 9] },
        { type: "cut", player: "4" },
      ],
    },
    {
      caption: {
        en: "Straight into the handoff: 2 takes the ball from 5 as 5 screens his defender.",
        zh: "直接手递手：2 号从 5 号手中接球，5 号挡住他的防守人。",
      },
      at: { "2": [8, 33] },
      actions: [
        { type: "cut", player: "2", via: [13, 28] },
        { type: "pass", from: "5", to: "2" },
        { type: "screen", player: "5", toward: [12, 25.5] },
      ],
    },
    {
      caption: { en: "2 drives downhill toward the middle; 5 rolls to the rim.", zh: "2 号向中路突破，5 号顺下篮下。" },
      at: { "2": [1, 20], "5": [3.5, 12.5] },
      actions: [
        { type: "dribble", player: "2", via: [4, 30] },
        { type: "cut", player: "5" },
      ],
    },
  ),
};
