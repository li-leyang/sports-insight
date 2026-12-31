import { steps } from "./build";
import type { Play } from "./types";

/** Elevator doors: the shooter runs between two screeners, who close together behind him. */
export const elevatorDoors: Play = {
  termId: "elevator-doors",
  summary: {
    en: "Elevator doors: 4 and 5 stand side by side near the top of the key with a gap between them. 2 runs up the middle of the lane and through the gap, the two close together behind him like elevator doors to block his defender, and 1 passes to 2 at the top for the three.",
    zh: "电梯门战术：4、5 号在弧顶附近并排站立，中间留出空隙。2 号从禁区中路上提，穿过空隙，两人随即合拢，像电梯门一样挡住他的防守人，1 号把球传给弧顶的 2 号投三分。",
  },
  assumptions: {
    en: "Offense only. 2's defender is assumed to trail him up the lane. On the board the doors close right after 2 is through, a step apart for clarity; on the floor it is one motion. The entry, with 1 on the right wing, is one of several.",
    zh: "只画进攻方。假设 2 号的防守人沿禁区在身后追。图中为了看清楚，2 号穿过后的下一步才“关门”；实战中这是一个连贯动作。1 号在右侧 45 度的发起方式只是其中一种。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 has the ball on the right wing, 2 in the lane, 4 and 5 side by side near the top with a gap: the doors are open.",
        zh: "落位：1 号在右侧 45 度持球，2 号在禁区内，4、5 号在弧顶附近并排站立，中间留空：电梯门开着。",
      },
      at: { "1": [18, 22], "2": [0, 9], "3": [-18, 22], "4": [-4.5, 25], "5": [4.5, 25] },
      ball: "1",
    },
    {
      caption: { en: "2 runs up the lane and through the gap.", zh: "2 号从禁区上提，穿过空隙。" },
      at: { "2": [0, 31] },
      actions: [{ type: "cut", player: "2" }],
    },
    {
      caption: {
        en: "The doors close: 4 and 5 step together behind 2 and block his defender.",
        zh: "关门：4、5 号在 2 号身后合拢，挡住他的防守人。",
      },
      at: { "4": [-2.1, 25], "5": [2.1, 25] },
      actions: [
        { type: "screen", player: "4", toward: [-0.5, 22] },
        { type: "screen", player: "5", toward: [0.5, 22] },
      ],
    },
    {
      caption: { en: "1 hits 2 at the top for the three.", zh: "1 号传给弧顶的 2 号投三分。" },
      actions: [{ type: "pass", from: "1", to: "2" }],
    },
  ),
};
