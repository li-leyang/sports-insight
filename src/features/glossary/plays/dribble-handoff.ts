import { steps } from "./build";
import type { Play } from "./types";

/** A dribble handoff: the big dribbles at the wing, hands the ball off while screening, then rolls. */
export const dribbleHandoff: Play = {
  termId: "dribble-handoff",
  summary: {
    en: "Dribble handoff: 5 dribbles from the top toward 2 on the right wing; 2 runs past him and takes the ball from his hands as 5 screens 2's defender, then 2 drives toward the middle while 5 rolls.",
    zh: "运球手递手：5 号从弧顶运球迎向右侧 45 度的 2 号；2 号从他身边跑过，接过手递球，5 号同时挡住 2 号的防守人；随后 2 号向中路突破，5 号顺下。",
  },
  assumptions: {
    en: "Offense only. The handoff happens at the right slot, with 2 coming from the wing on the outside of 5; 5 screens the defender trailing 2. 2 could also keep it for a pull-up three. The handoff is drawn as a short pass.",
    zh: "只画进攻方。手递手发生在右侧弧顶附近，2 号从 45 度绕到 5 号外侧接球；5 号挡住追在 2 号身后的防守人。2 号也可以直接急停投三分。手递手在图中画成一次短传。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 5 has the ball up top, 2 on the right wing, 1 on the left wing, 3 and 4 in the corners.",
        zh: "落位：5 号弧顶持球，2 号在右侧 45 度，1 号在左侧 45 度，3、4 号在底角。",
      },
      at: { "1": [-18, 22], "2": [18, 22], "3": [-22.5, 3], "4": [22.5, 3], "5": [0, 32] },
      ball: "5",
    },
    {
      caption: { en: "5 dribbles toward 2 on the right side.", zh: "5 号向右侧的 2 号运球。" },
      at: { "5": [9, 28] },
      actions: [{ type: "dribble", player: "5" }],
    },
    {
      caption: {
        en: "The handoff: 2 runs past 5 and takes the ball as 5 screens 2's defender.",
        zh: "手递手：2 号从 5 号身边跑过接球，5 号挡住 2 号的防守人。",
      },
      at: { "2": [9.5, 31.5] },
      actions: [
        { type: "cut", player: "2", via: [14, 27.5] },
        { type: "pass", from: "5", to: "2" },
        { type: "screen", player: "5", toward: [13, 25] },
      ],
    },
    {
      caption: {
        en: "2 drives downhill toward the middle; 5 rolls to the rim.",
        zh: "2 号向中路突破，5 号顺下篮下。",
      },
      at: { "2": [2, 20], "5": [6, 11] },
      actions: [
        { type: "dribble", player: "2", via: [5, 30] },
        { type: "cut", player: "5" },
      ],
    },
  ),
};
