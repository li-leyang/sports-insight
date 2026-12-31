import { steps } from "./build";
import type { Play } from "./types";

/** The inverted pick-and-roll: a guard screens for the big with the ball, then pops for a three. */
export const invertedPickAndRoll: Play = {
  termId: "inverted-pick-and-roll",
  summary: {
    en: "Inverted pick-and-roll: the big, 5, has the ball up top and the guard, 1, screens for him. 5 drives right; 1 pops out behind the arc. A switch would leave a big on the guard, so 5 kicks to 1 for the three.",
    zh: "反向挡拆：内线 5 号在弧顶持球，后卫 1 号为他掩护。5 号向右突破，1 号外弹到三分线外。防守若换防，就是大个子防后卫，5 号回传 1 号投三分。",
  },
  assumptions: {
    en: "Offense only. A playmaking big (5) has the ball at the top after a pass; the guard (1) comes from the right slot to screen and pops to the left side of the top, as in the Curry and Draymond Green action. The guard can also slip to the rim.",
    zh: "只画进攻方。能组织的内线 5 号接球后在弧顶持球；后卫 1 号从右侧弧顶上来掩护，随后向左侧弧顶外弹，类似库里和格林的配合。后卫也可以掩护后直接切向篮下。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: the big, 5, has the ball up top; the guard, 1, is on the right slot; 2 and 3 in the corners, 4 on the left wing.",
        zh: "落位：内线 5 号弧顶持球，后卫 1 号在右侧弧顶；2、3 号在底角，4 号在左侧 45 度。",
      },
      at: { "1": [10, 29.5], "2": [22.5, 3], "3": [-22.5, 3], "4": [-18, 23], "5": [0, 33] },
      ball: "5",
    },
    {
      caption: { en: "The guard screens for the big: 1 screens for 5.", zh: "后卫给内线掩护：1 号为 5 号掩护。" },
      at: { "1": [3.5, 30.5] },
      actions: [{ type: "screen", player: "1", toward: [0, 29.5] }],
    },
    {
      caption: {
        en: "5 drives right off the screen; 1 pops back out behind the arc.",
        zh: "5 号借掩护向右突破，1 号退到三分线外。",
      },
      at: { "5": [8.5, 25], "1": [-6, 30.5] },
      actions: [
        { type: "dribble", player: "5", via: [5.5, 34] },
        { type: "cut", player: "1", via: [0, 32.5] },
      ],
    },
    {
      caption: {
        en: "If they switch, a big is on the guard: 5 kicks to 1 for the three.",
        zh: "如果换防，就是大个子防后卫：5 号回传 1 号投三分。",
      },
      actions: [{ type: "pass", from: "5", to: "1" }],
    },
  ),
};
