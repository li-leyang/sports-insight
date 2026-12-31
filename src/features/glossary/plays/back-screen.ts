import { steps } from "./build";
import type { Play } from "./types";

/** The back screen: a screen behind the wing's defender, so the wing cuts to the rim. */
export const backScreen: Play = {
  termId: "back-screen",
  summary: {
    en: "Back screen: 5 steps out from the right elbow and screens behind 2's defender, on his blind side. 2 cuts over the top of the screen to the rim, and 1 lobs it to him; 5 then pops back out.",
    zh: "背掩护：5 号从右肘区出来，在 2 号防守人身后（视线盲区）掩护。2 号从掩护上方切向篮下，1 号高吊给他；5 号随后拉出。",
  },
  assumptions: {
    en: "Offense only. 2's defender is assumed to play him high, on the top side, as when denying; the screen is set behind him, on the basket side. The lob is one finish; a bounce pass works if the help is late.",
    zh: "只画进攻方。假设 2 号的防守人防得较高（在上方，像在封堵），掩护设在他身后靠篮筐一侧。高吊是收尾方式之一，协防慢的话击地传球也可以。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 up top, 2 on the right wing, 5 at the right elbow, 3 on the left wing, 4 in the left corner.",
        zh: "落位：1 号弧顶，2 号在右侧 45 度，5 号在右肘区，3 号在左侧 45 度，4 号在左侧底角。",
      },
      at: { "1": [0, 31], "2": [18, 22], "3": [-18, 22], "4": [-22.5, 3], "5": [8, 19.5] },
      ball: "1",
    },
    {
      caption: {
        en: "5 steps out and screens behind 2's defender, on his blind side.",
        zh: "5 号出来，在 2 号防守人身后的盲区掩护。",
      },
      at: { "5": [13, 18.5] },
      actions: [{ type: "screen", player: "5", toward: [16, 21.5] }],
    },
    {
      caption: {
        en: "2 cuts over the top of the screen to the rim; 5 pops back out to the elbow.",
        zh: "2 号从掩护上方切向篮下，5 号拉回肘区。",
      },
      at: { "2": [3, 9], "5": [8, 22] },
      actions: [
        { type: "cut", player: "2", via: [12, 23] },
        { type: "cut", player: "5" },
      ],
    },
    {
      caption: { en: "1 lobs it to 2 at the rim.", zh: "1 号高吊给篮下的 2 号。" },
      actions: [{ type: "pass", from: "1", to: "2" }],
    },
  ),
};
