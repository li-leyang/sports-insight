import { steps } from "./build";
import type { Play } from "./types";

/** An isolation: the ball goes to the scorer on the wing and everyone clears to the other side. */
export const isolation: Play = {
  termId: "isolation",
  summary: {
    en: "Isolation: 1 passes to 2 on the right wing. 1, 4 and 5 clear out to the left side, leaving the whole right side empty, and 2 attacks his defender one-on-one, driving toward the rim.",
    zh: "单打：1 号传球给右侧 45 度的 2 号。1、4、5 号全部拉到左侧，把右侧完全清空，2 号一对一进攻防守人，向篮下突破。",
  },
  assumptions: {
    en: "Offense only. A wing isolation, with the clear-out to the weak side; isolations are also run from the top or the post. 2's drive goes toward the middle; he could just as well go baseline or pull up.",
    zh: "只画进攻方。这是 45 度单打，其余人拉到弱侧；单打也常在弧顶或低位发起。2 号向中路突破，他同样可以走底线或急停跳投。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 up top, 2 and 3 on the wings, 4 on the right block, 5 at the right elbow.",
        zh: "落位：1 号弧顶，2、3 号在两侧 45 度，4 号在右侧低位，5 号在右肘区。",
      },
      at: { "1": [0, 31], "2": [18, 22], "3": [-18, 22], "4": [9.5, 7.5], "5": [8, 19.5] },
      ball: "1",
    },
    {
      caption: { en: "1 gets the ball to 2 on the right wing.", zh: "1 号把球传给右侧 45 度的 2 号。" },
      actions: [{ type: "pass", from: "1", to: "2" }],
    },
    {
      caption: {
        en: "The clear-out: 1, 4 and 5 all go to the left side, so the right side is empty.",
        zh: "清空：1、4、5 号都拉到左侧，右侧完全空出来。",
      },
      at: { "1": [-11, 30], "4": [-22.5, 3], "5": [-9.5, 9] },
      actions: [
        { type: "cut", player: "1" },
        { type: "cut", player: "4", via: [0, 8] },
        { type: "cut", player: "5", via: [-1, 15] },
      ],
    },
    {
      caption: { en: "2 attacks one-on-one and drives to the rim.", zh: "2 号一对一进攻，突破到篮下。" },
      at: { "2": [4.5, 9.5] },
      actions: [{ type: "dribble", player: "2", via: [13, 14] }],
    },
  ),
};
