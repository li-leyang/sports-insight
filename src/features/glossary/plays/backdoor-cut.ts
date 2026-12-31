import { steps } from "./build";
import type { Play } from "./types";

/** The backdoor cut: when the wing is overplayed, he cuts behind his defender to the rim. */
export const backdoorCut: Play = {
  termId: "backdoor-cut",
  summary: {
    en: "Backdoor cut: x2 overplays 2 on the right wing to deny the pass from 1. 2 steps out to sell it, then cuts behind x2 to the rim, and 1 throws him a bounce pass for a layup.",
    zh: "反跑（backdoor）：x2 在右侧 45 度紧贴 2 号，封堵 1 号的传球路线。2 号先往外迈一步，随即从 x2 身后切向篮下，1 号击地传球给他上篮。",
  },
  assumptions: {
    en: "The right side is clear (no one in the corner) and 5 is on the left block, so the lane behind x2 is open. x2 denies with his hand and foot in the passing lane. The pass is drawn straight; it is usually a bounce pass.",
    zh: "右侧拉空（底角无人），5 号在左侧低位，所以 x2 身后的通道是空的。x2 用手和脚封住传球路线。传球画成直线，实战通常是击地传球。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 up top; 2 on the right wing, and x2 overplays him to deny the pass.",
        zh: "落位：1 号弧顶；2 号在右侧 45 度，x2 紧贴他封堵传球。",
      },
      at: {
        "1": [0, 31],
        "2": [18, 22],
        "3": [-18, 22],
        "4": [-22.5, 3],
        "5": [-9, 7.5],
        x1: [0, 27.5],
        x2: [15.5, 24.5],
        x3: [-12.5, 17],
        x4: [-18.5, 6.5],
        x5: [-6, 8.5],
      },
      ball: "1",
    },
    {
      caption: {
        en: "2 steps out as if to get open; x2 stays in the passing lane.",
        zh: "2 号往外迈步像是要接球，x2 继续卡住传球路线。",
      },
      at: { "2": [19.5, 26], x2: [16.5, 28] },
      actions: [
        { type: "cut", player: "2" },
        { type: "cut", player: "x2" },
      ],
    },
    {
      caption: {
        en: "The backdoor: 2 plants and cuts behind x2, straight to the rim.",
        zh: "反跑：2 号急停，从 x2 身后直接切向篮下。",
      },
      at: { "2": [4, 8], x2: [13, 20] },
      actions: [
        { type: "cut", player: "2", via: [17, 14] },
        { type: "cut", player: "x2" },
      ],
    },
    {
      caption: { en: "1 bounces it to 2 for the layup.", zh: "1 号击地传给 2 号上篮。" },
      actions: [{ type: "pass", from: "1", to: "2" }],
    },
  ),
};
