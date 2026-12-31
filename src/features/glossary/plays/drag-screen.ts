import { steps } from "./build";
import type { Play } from "./types";

/** A drag screen: in transition, the trailing big screens for the ball handler before the defense is set. */
export const dragScreen: Play = {
  termId: "drag-screen",
  summary: {
    en: "Drag screen: in transition, 1 brings the ball over half court while 4 has run to the rim and 2 and 3 to the corners; the trailer, 5, sprints up and screens for 1 before the defense is set, then rolls, and 1 hits him.",
    zh: "顺势掩护（drag screen）：转换进攻中，1 号运球过半场，4 号已冲到篮下，2、3 号跑到底角；落在后面的 5 号赶上来，在防守落位前为 1 号掩护后顺下，1 号传给他。",
  },
  assumptions: {
    en: "Offense only. A single drag by the trailer (5); a double drag would add a second screener. 4 has rim-run to the left block and the wings are filling the corners. The screen is set just above the arc, a little to the left, and 1 goes right.",
    zh: "只画进攻方。只画一名落在后面的内线（5 号）做单掩护；双掩护（double drag）会再加一名掩护人。4 号已冲到左侧低位，两翼填到底角。掩护设在三分线外稍偏左的位置，1 号向右走。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: in transition, 1 crosses half court; 4 has run to the rim, 2 and 3 fill the corners, 5 trails.",
        zh: "落位：转换进攻，1 号运球过半场；4 号已冲到篮下，2、3 号填到底角，5 号落在后面。",
      },
      at: { "1": [-2, 44], "2": [22.5, 3], "3": [-22.5, 3], "4": [-8.5, 7], "5": [-9, 46] },
      ball: "1",
    },
    {
      caption: {
        en: "As 1 comes up the floor, the trailer 5 sprints in and screens before the defense is set.",
        zh: "1 号推进时，落在后面的 5 号快速跟上，在防守落位前掩护。",
      },
      at: { "1": [-1, 36], "5": [2.5, 34] },
      actions: [
        { type: "dribble", player: "1" },
        { type: "screen", player: "5", toward: [0.5, 32] },
      ],
    },
    {
      caption: {
        en: "1 goes right off the drag; 5 rolls to the rim behind him.",
        zh: "1 号借掩护向右突破，5 号在他身后顺下。",
      },
      at: { "1": [8, 24], "5": [1, 12] },
      actions: [
        { type: "dribble", player: "1", via: [5.5, 36] },
        { type: "cut", player: "5", via: [3, 24] },
      ],
    },
    {
      caption: {
        en: "Against a defense still finding its men, 1 hits 5 on the roll.",
        zh: "防守还在找人，1 号传给顺下的 5 号。",
      },
      actions: [{ type: "pass", from: "1", to: "5" }],
    },
  ),
};
