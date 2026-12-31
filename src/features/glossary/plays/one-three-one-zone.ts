import { steps } from "./build";
import type { Play } from "./types";

/** The 1-3-1 zone: one up top, three across the middle, one on the baseline; it traps when the ball goes to a wing. */
export const oneThreeOneZone: Play = {
  termId: "one-three-one-zone",
  summary: {
    en: "1-3-1 zone: x1 at the top, x2, x5 and x3 across the middle and x4 on the baseline. When the ball goes to 4 on the right wing, x3 and x1 trap him, x5 fronts the ball-side high post, x2 drops to the middle and x4 runs to the ball-side block. 4 throws over the trap to 2, and x2 runs out at him.",
    zh: "1-3-1 联防：x1 在弧顶，x2、x5、x3 横排中路，x4 在底线。球传到右侧 45 度的 4 号时，x3 和 x1 包夹他，x5 封堵强侧高位，x2 退到中路，x4 跑到强侧低位。4 号越过包夹传给 2 号，x2 冲出去扑防。",
  },
  assumptions: {
    en: "The offense is in a 2-1-2 look against it, with no one at the high post; the trap is the wing trap by the wing and the point defender, the 1-3-1's signature. Teams vary in who covers the weak side once they trap.",
    zh: "进攻方用 2-1-2 站位应对，高位没人；包夹由 45 度和弧顶的防守人在侧翼完成，这是 1-3-1 的招牌。包夹之后由谁照看弱侧，各队不尽相同。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: x1 at the top, x2, x5 and x3 across the middle, x4 on the baseline; 1 has the ball at the right slot.",
        zh: "落位：x1 在弧顶，x2、x5、x3 横排中路，x4 在底线；1 号在右侧弧顶持球。",
      },
      at: {
        "1": [7, 31],
        "2": [-7, 31],
        "3": [-20, 16],
        "4": [20, 16],
        "5": [-8, 8.5],
        x1: [4, 27.5],
        x2: [-11, 20],
        x3: [11, 20],
        x4: [0, 8],
        x5: [0, 18],
      },
      ball: "1",
    },
    {
      caption: {
        en: "1 passes to 4 on the right wing: x3 and x1 trap him.",
        zh: "1 号传给右侧 45 度的 4 号：x3 和 x1 包夹他。",
      },
      at: { x3: [17, 13], x1: [17, 19.5] },
      actions: [
        { type: "pass", from: "1", to: "4" },
        { type: "cut", player: "x3" },
        { type: "cut", player: "x1" },
      ],
    },
    {
      caption: {
        en: "Behind the trap: x5 fronts the ball-side high post, x2 drops to the middle, x4 runs to the ball-side block.",
        zh: "包夹身后：x5 封堵强侧高位，x2 退到中路，x4 跑到强侧低位。",
      },
      at: { x5: [8, 16], x2: [-1, 20], x4: [8, 6.5] },
      actions: [
        { type: "cut", player: "x5" },
        { type: "cut", player: "x2" },
        { type: "cut", player: "x4" },
      ],
    },
    {
      caption: { en: "4 throws over the trap to 2; x2 runs out at him.", zh: "4 号越过包夹传给 2 号，x2 冲出去扑防。" },
      at: { x2: [-5.5, 27.5] },
      actions: [
        { type: "pass", from: "4", to: "2" },
        { type: "cut", player: "x2" },
      ],
    },
  ),
};
