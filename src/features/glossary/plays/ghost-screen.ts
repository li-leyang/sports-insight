import { HIGH_PNR, HIGH_PNR_SETUP, steps } from "./build";
import type { Play } from "./types";

/** The ghost screen: the screener runs up as if to screen, then pops away before contact. */
export const ghostScreen: Play = {
  termId: "ghost-screen",
  summary: {
    en: "Ghost screen: 5 runs up as if to set a ball screen for 1, and x5 steps up to take 1. Before any contact 5 pops out behind the arc, both x1 and x5 are left on 1, and 1 passes to the open 5 for a three as x5 scrambles back.",
    zh: "虚掩护：5 号跑上来像是要给 1 号做持球掩护，x5 上前准备接防 1 号。还没接触，5 号就外弹到三分线外，x1、x5 都留在 1 号身上，1 号传给空位的 5 号投三分，x5 慌忙回追。",
  },
  assumptions: {
    en: "The defense is assumed to plan to switch, so x5 steps up early to take 1; against a drop, a ghost is less useful. 5 pops to the right slot. No screen is drawn: there is no contact, which is the point.",
    zh: "假设防守方准备换防，所以 x5 提前上前接防 1 号；面对沉退（drop）防守，虚掩护的效果会差很多。5 号外弹到右侧弧顶。图中不画掩护：没有身体接触正是这个战术的要点。",
  },
  steps: steps(
    { caption: HIGH_PNR_SETUP, at: HIGH_PNR, ball: "1" },
    {
      caption: {
        en: "5 runs up as if to screen for 1; x5 steps up, ready to switch onto 1.",
        zh: "5 号跑上来像是要给 1 号掩护，x5 上前准备换防 1 号。",
      },
      at: { "5": [5.5, 27], x5: [3.5, 24.5] },
      actions: [
        { type: "cut", player: "5" },
        { type: "cut", player: "x5" },
      ],
    },
    {
      caption: {
        en: "The ghost: 5 pops out behind the arc before any contact; x1 and x5 are both on 1.",
        zh: "虚掩护：还没接触，5 号就外弹到三分线外；x1、x5 都在 1 号身上。",
      },
      at: { "5": [15, 26.5], x5: [3, 28] },
      actions: [
        { type: "cut", player: "5", via: [9, 29.5] },
        { type: "cut", player: "x5" },
      ],
    },
    {
      caption: {
        en: "1 passes to the open 5 for the three; x5 scrambles back too late.",
        zh: "1 号传给空位的 5 号投三分，x5 回追已经来不及。",
      },
      at: { x5: [11, 25] },
      actions: [
        { type: "pass", from: "1", to: "5" },
        { type: "cut", player: "x5" },
      ],
    },
  ),
};
