import type { Play } from "./types";

/** Spain pick-and-roll: a high ball screen with a back screen on the roller's defender, then the screener pops. */
export const spainPickAndRoll: Play = {
  termId: "spain-pick-and-roll",
  summary: {
    en: "Spain pick-and-roll: 5 screens for 1 at the top while 2, stacked behind him, back-screens x5. 1 drives right, 5 rolls free past the stuck x5, x2 leaves 2 to stop the roll, and 2 pops out to the top for a three.",
    zh: "西班牙挡拆：5 号在弧顶为 1 号掩护，站在他身后的 2 号同时给 x5 做背掩护。1 号向右突破，5 号甩开被卡住的 x5 顺下，x2 放掉 2 号去堵顺下者，2 号外弹到弧顶接球投三分。",
  },
  assumptions: {
    en: "A high ball screen for a right-handed guard against drop coverage, which the back screen is built to beat. The back screener is a shooter (2) who starts at the free-throw line. x2 helps on the roller, so the pop is the open read; if x2 stays home, 5 gets the layup.",
    zh: "假设对右手持球人的弧顶高位挡拆，防守方用下沉防守，背掩护正是为破解它而设计的。做背掩护的是射手 2 号，从罚球线附近出发。这里 x2 去协防顺下者，所以外弹投篮是空位；如果 x2 不动，5 号就能轻松上篮。",
  },
  steps: [
    {
      caption: {
        en: "Setup: 1 up top with the ball, 5 coming up from the right elbow, 2 at the free-throw line, 3 and 4 in the corners.",
        zh: "落位：1 号弧顶持球，5 号从右肘区上来，2 号在罚球线，3、4 号在底角。",
      },
      players: [
        { id: "1", at: [0, 34], ball: true },
        { id: "2", at: [0, 21] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [22.5, 3] },
        { id: "5", at: [6.5, 25] },
        { id: "x1", at: [0, 30.5] },
        { id: "x2", at: [0, 17.5] },
        { id: "x3", at: [-19, 6.5] },
        { id: "x4", at: [19, 6.5] },
        { id: "x5", at: [5.5, 21.5] },
      ],
      actions: [],
    },
    {
      caption: {
        en: "5 screens x1; x5 sits back in drop, below the screen. 2 steps in behind x5 and back-screens him: the stack.",
        zh: "5 号掩护 x1，x5 留在掩护下方下沉防守。2 号绕到 x5 身后给他做背掩护，形成叠掩护。",
      },
      players: [
        { id: "1", at: [0, 34], ball: true },
        { id: "2", at: [4, 21.5] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [22.5, 3] },
        { id: "5", at: [3.5, 31.5] },
        { id: "x1", at: [0, 30.5] },
        { id: "x2", at: [1.5, 17.5] },
        { id: "x3", at: [-19, 6.5] },
        { id: "x4", at: [19, 6.5] },
        { id: "x5", at: [3.5, 25.5] },
      ],
      actions: [
        { type: "screen", player: "5", on: "x1" },
        { type: "screen", player: "2", on: "x5" },
        { type: "cut", player: "x5" },
        { type: "cut", player: "x2" },
      ],
    },
    {
      caption: {
        en: "1 comes off the screen; 5 rolls past x5, who is stuck on 2's back screen. x2 has to leave 2 to stop the roll.",
        zh: "1 号借掩护突破，5 号顺下甩开被 2 号背掩护卡住的 x5。x2 只能放掉 2 号去堵顺下者。",
      },
      players: [
        { id: "1", at: [8, 29], ball: true },
        { id: "2", at: [4, 21.5] },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [22.5, 3] },
        { id: "5", at: [0, 12] },
        { id: "x1", at: [6, 32.5] },
        { id: "x2", at: [1.5, 8.5] },
        { id: "x3", at: [-19, 6.5] },
        { id: "x4", at: [19, 6.5] },
        { id: "x5", at: [3.5, 25.5] },
      ],
      actions: [
        { type: "dribble", player: "1", via: [5, 35.5] },
        { type: "cut", player: "x1", via: [3, 35.5] },
        { type: "cut", player: "5", via: [0, 26] },
        { type: "cut", player: "x2" },
      ],
    },
    {
      caption: {
        en: "2 pops out behind the play to the top; 1 swings it to him for an open three.",
        zh: "2 号从掩护后外弹到弧顶，1 号传给他投空位三分。",
      },
      players: [
        { id: "1", at: [8, 29] },
        { id: "2", at: [-6, 30], ball: true },
        { id: "3", at: [-22.5, 3] },
        { id: "4", at: [22.5, 3] },
        { id: "5", at: [0, 12] },
        { id: "x1", at: [6, 32.5] },
        { id: "x2", at: [1.5, 8.5] },
        { id: "x3", at: [-19, 6.5] },
        { id: "x4", at: [19, 6.5] },
        { id: "x5", at: [3.5, 25.5] },
      ],
      actions: [
        { type: "cut", player: "2", via: [-1.5, 23] },
        { type: "pass", from: "1", to: "2" },
      ],
    },
  ],
};
