import type { Play } from "./types";

/** Drop coverage against a high pick-and-roll: x5 sinks to protect the rim, x1 chases over the top. */
export const dropCoverage: Play = {
  termId: "drop-coverage",
  summary: {
    en: "Drop coverage: as 5 screens for 1, x5 sinks back toward the rim while x1 fights over the screen and trails; x5 stays between the ball and the roller, so 1's open shot is the midrange pull-up.",
    zh: "下沉防守：5 号为 1 号掩护时，x5 退向篮下，x1 从掩护上方追防；x5 始终挡在持球人和顺下者之间，留给 1 号的是中距离急停跳投。",
  },
  assumptions: {
    en: "A high ball screen for a right-handed guard, as on the pick-and-roll board. x1 goes over the screen. Drop depth varies by team and by the shooter; here x5 sits at about the free-throw line when the screen is set. The weak side stays home.",
    zh: "与挡拆图相同：右手持球人、弧顶高位掩护。x1 从掩护上方绕过。下沉的深度因球队和持球人的投篮能力而异，这里设为掩护时 x5 退到罚球线附近。弱侧防守人不动。",
  },
  steps: [
    {
      caption: {
        en: "Setup: 1 has the ball up top, 5 at the right elbow; each defender is between his man and the rim.",
        zh: "落位：1 号弧顶持球，5 号在右肘区；每名防守人站在对位球员和篮筐之间。",
      },
      players: [
        { id: "1", at: [0, 33], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [8, 19.5] },
        { id: "x1", at: [0, 29.5] },
        { id: "x2", at: [19.5, 5.5] },
        { id: "x3", at: [-18.5, 6.5] },
        { id: "x4", at: [-14.5, 20] },
        { id: "x5", at: [5, 16.5] },
      ],
      actions: [],
    },
    {
      caption: {
        en: "5 screens x1. x5 does not come up: he drops to about the free-throw line.",
        zh: "5 号掩护 x1。x5 不上提，退到罚球线附近。",
      },
      players: [
        { id: "1", at: [0, 33], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [3.5, 30.5] },
        { id: "x1", at: [0, 29.5] },
        { id: "x2", at: [19.5, 5.5] },
        { id: "x3", at: [-18.5, 6.5] },
        { id: "x4", at: [-14.5, 20] },
        { id: "x5", at: [3.5, 22.5] },
      ],
      actions: [
        { type: "screen", player: "5", on: "x1" },
        { type: "cut", player: "x5" },
      ],
    },
    {
      caption: {
        en: "1 comes off the screen; x1 goes over the top and trails. x5 backs up in front of the rim, between 1 and the rolling 5.",
        zh: "1 号借掩护突破，x1 从掩护上方绕过并在身后追防；x5 后撤护筐，卡在 1 号和顺下的 5 号之间。",
      },
      players: [
        { id: "1", at: [8, 26], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [1, 17] },
        { id: "x1", at: [6, 29.5] },
        { id: "x2", at: [19.5, 5.5] },
        { id: "x3", at: [-18.5, 6.5] },
        { id: "x4", at: [-14.5, 20] },
        { id: "x5", at: [3.5, 12] },
      ],
      actions: [
        { type: "dribble", player: "1", via: [5.5, 34] },
        { type: "cut", player: "x1", via: [3, 34.5] },
        { type: "cut", player: "5", via: [3, 24] },
        { type: "cut", player: "x5" },
      ],
    },
    {
      caption: {
        en: "The trade-off: 1 pulls up from midrange, the shot drop gives up. x5 stays home on 5; x1 contests from behind.",
        zh: "代价：1 号中距离急停跳投，这正是下沉防守让出的投篮。x5 守住 5 号不动，x1 从身后干扰。",
      },
      players: [
        { id: "1", at: [7.5, 21], ball: true },
        { id: "2", at: [22.5, 3] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [-18, 23] },
        { id: "5", at: [1, 17] },
        { id: "x1", at: [6.5, 24.5] },
        { id: "x2", at: [19.5, 5.5] },
        { id: "x3", at: [-18.5, 6.5] },
        { id: "x4", at: [-14.5, 20] },
        { id: "x5", at: [3.5, 12] },
      ],
      actions: [
        { type: "dribble", player: "1" },
        { type: "cut", player: "x1" },
      ],
    },
  ],
};
