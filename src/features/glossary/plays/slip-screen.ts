import { HIGH_PNR, steps } from "./build";
import type { Play } from "./types";

/** The slip: the screener heads up to screen, then cuts to the rim before contact, as the defense jumps out. */
export const slipScreen: Play = {
  termId: "slip-screen",
  summary: {
    en: "Slip screen: 5 runs up as if to screen for 1 and x5 jumps out early to hedge or switch. Before making contact, 5 slips to the rim behind him, and 1 passes to him for a layup.",
    zh: "假掩护真切入（slip）：5 号跑上来像是要给 1 号掩护，x5 提前扑出准备延误或换防。5 号在接触前转身切向篮下，1 号传给他上篮。",
  },
  assumptions: {
    en: "A high ball screen for a right-handed guard against a defense that hedges or switches, so x5 steps up early. 5 never sets the screen: there is no T on this board. The pass is shown as a direct pass; a bounce pass or lob is as common.",
    zh: "假设对右手持球人的弧顶高位挡拆，防守准备延误或换防，所以 x5 提前上提。5 号根本没有完成掩护，所以图中没有掩护符号。传球画成直传，实际上击地或高吊同样常见。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 up top, 5 at the right elbow; each defender between his man and the rim.",
        zh: "落位：1 号弧顶，5 号在右肘区；每名防守人站在对位球员和篮筐之间。",
      },
      at: HIGH_PNR,
      ball: "1",
    },
    {
      caption: {
        en: "5 runs up as if to screen; x5 jumps out early to hedge or switch.",
        zh: "5 号跑上来像是要掩护，x5 提前扑出，准备延误或换防。",
      },
      at: { "5": [4, 27.5], x5: [7.5, 28] },
      actions: [
        { type: "cut", player: "5" },
        { type: "cut", player: "x5" },
      ],
    },
    {
      caption: {
        en: "The slip: before contact, 5 turns and cuts to the rim behind x5, who is caught up high.",
        zh: "假掩护：接触前 5 号转身切向篮下，x5 被留在高位。",
      },
      at: { "5": [1.5, 12], x5: [5, 31] },
      actions: [
        { type: "cut", player: "5", via: [3, 22] },
        { type: "cut", player: "x5" },
      ],
    },
    {
      caption: { en: "1 hits 5 behind the defense for a layup.", zh: "1 号传给防守身后的 5 号上篮。" },
      at: { "5": [1, 9] },
      actions: [
        { type: "cut", player: "5" },
        { type: "pass", from: "1", to: "5" },
      ],
    },
  ),
};
