import { steps } from "./build";
import type { Play } from "./types";

/** The closeout: the help defender sprints at the shooter, then chops his feet to arrive under control. */
export const closeout: Play = {
  termId: "closeout",
  summary: {
    en: "Closeout: x3 is helping in the lane while 2 has the ball on the right wing. 2 skips it across to 3 on the left wing, and x3 sprints out at him, then chops his feet for the last steps to arrive balanced with a hand up, close enough to contest the shot without being beaten off the dribble.",
    zh: "扑防：2 号在右侧 45 度持球，x3 在禁区协防。2 号转移长传给左侧 45 度的 3 号，x3 冲向他，最后几步用小碎步减速，举手到位，既能干扰投篮又不会被突破。",
  },
  assumptions: {
    en: "The closeout is drawn in two parts, the sprint and the chop, to show the change of pace; on the floor it is one run. x3 comes out slightly to the middle side of 3, the common teaching that forces him toward the baseline.",
    zh: "图中把扑防分成冲刺和碎步减速两段，以表现节奏变化；实战中是一气呵成的。x3 扑到 3 号略偏中路的一侧，这是常见教法，逼他往底线方向走。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 2 has the ball on the right wing; x3 is far off 3, helping in the lane.",
        zh: "落位：2 号在右侧 45 度持球；x3 远离 3 号，在禁区协防。",
      },
      at: {
        "1": [0, 31],
        "2": [18, 22],
        "3": [-18, 22],
        "4": [22.5, 3],
        "5": [-9, 7.5],
        x1: [3, 26.5],
        x2: [15.5, 19.5],
        x3: [-6, 15],
        x4: [19, 6],
        x5: [-6.5, 9],
      },
      ball: "2",
    },
    {
      caption: { en: "2 skips it across to 3 on the left wing.", zh: "2 号转移长传给左侧 45 度的 3 号。" },
      actions: [{ type: "pass", from: "2", to: "3" }],
    },
    {
      caption: { en: "x3 sprints out at 3.", zh: "x3 全速冲向 3 号。" },
      at: { x3: [-12.5, 18.5], x1: [0, 27] },
      actions: [
        { type: "cut", player: "x3" },
        { type: "cut", player: "x1" },
      ],
    },
    {
      caption: {
        en: "The last steps are short and choppy: x3 arrives balanced, hand up, on the middle side.",
        zh: "最后几步用小碎步：x3 平衡到位，举手干扰，站在偏中路的一侧。",
      },
      at: { x3: [-15, 19.5] },
      actions: [{ type: "cut", player: "x3" }],
    },
  ),
};
