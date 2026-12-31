import { steps } from "./build";
import type { Play } from "./types";

/** The give-and-go: pass to the wing, cut straight to the rim, get it back. */
export const giveAndGo: Play = {
  termId: "give-and-go",
  summary: {
    en: "Give-and-go: 1 passes to 2 on the right wing, then cuts hard to the basket in front of his defender, and 2 passes it right back for a layup.",
    zh: "传切配合：1 号传球给右侧 45 度的 2 号，随即从防守人身前快速切向篮下，2 号立刻回传，1 号上篮。",
  },
  assumptions: {
    en: "Offense only. 1 cuts in front of his defender, toward the ball, the classic basket cut after a pass; the right side is clear, with 5 waiting on the left block. The return pass is shown as a direct pass; a bounce pass is as common.",
    zh: "只画进攻方。1 号从防守人身前、向球的一侧切入，这是传球后最经典的切入；右侧拉空，5 号在左侧低位等候。回传画成直传，击地传球同样常见。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 up top, 2 and 3 on the wings, 4 in the left corner, 5 on the left block.",
        zh: "落位：1 号弧顶，2、3 号在两侧 45 度，4 号在左侧底角，5 号在左侧低位。",
      },
      at: { "1": [0, 31], "2": [18, 22], "3": [-18, 22], "4": [-22.5, 3], "5": [-9, 7.5] },
      ball: "1",
    },
    {
      caption: { en: "The give: 1 passes to 2 on the right wing.", zh: "传：1 号传给右侧 45 度的 2 号。" },
      actions: [{ type: "pass", from: "1", to: "2" }],
    },
    {
      caption: {
        en: "The go: 1 cuts hard to the rim, in front of his defender.",
        zh: "切：1 号从防守人身前快速切向篮下。",
      },
      at: { "1": [3, 10] },
      actions: [{ type: "cut", player: "1", via: [4, 24] }],
    },
    {
      caption: { en: "2 gives it right back for the layup.", zh: "2 号立即回传，1 号上篮。" },
      actions: [{ type: "pass", from: "2", to: "1" }],
    },
  ),
};
