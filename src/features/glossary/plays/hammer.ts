import { steps } from "./build";
import type { Play } from "./types";

/** Hammer: a baseline drive, and a weak-side screen frees the shooter in the far corner for the pass across. */
export const hammer: Play = {
  termId: "hammer",
  summary: {
    en: "Hammer: 1 drives the baseline from the right wing. On the far side, 4 screens 2's defender, who has sunk in to help, and 2 fades to the left corner. 1 throws it across the floor to 2 for the corner three.",
    zh: "锤子战术：1 号从右侧 45 度沿底线突破。弱侧的 4 号给内收协防的 2 号防守人掩护，2 号退到左侧底角。1 号横传到另一侧，2 号底角三分。",
  },
  assumptions: {
    en: "Offense only. 2's defender is assumed to have sunk in to help on the drive, so 4 screens him from the inside and 2 fades to the corner. The Spurs ran it out of many sets; this is the bare action. The pass is drawn straight across, over the help.",
    zh: "只画进攻方。假设 2 号的防守人内收协防突破，所以 4 号从内侧挡住他，2 号退到底角。马刺从多种落位打出这个配合，这里只画核心动作。传球画成越过协防的横传直线。",
  },
  steps: steps(
    {
      caption: {
        en: "Setup: 1 has the ball on the right wing, 2 on the left wing, 3 up top, 4 on the left block, 5 at the right elbow.",
        zh: "落位：1 号在右侧 45 度持球，2 号在左侧 45 度，3 号弧顶，4 号在左侧低位，5 号在右肘区。",
      },
      at: { "1": [18, 22], "2": [-19, 19], "3": [0, 31], "4": [-9, 8], "5": [8, 19.5] },
      ball: "1",
    },
    {
      caption: { en: "1 drives the baseline from the right wing.", zh: "1 号从右侧 45 度沿底线突破。" },
      at: { "1": [12.5, 6.5] },
      actions: [{ type: "dribble", player: "1", via: [18, 10] }],
    },
    {
      caption: {
        en: "The hammer: 4 screens 2's defender from the inside, and 2 fades to the left corner.",
        zh: "锤子掩护：4 号从内侧挡住 2 号的防守人，2 号退到左侧底角。",
      },
      at: { "2": [-22, 10], "4": [-18.5, 14] },
      actions: [
        { type: "screen", player: "4", toward: [-16.5, 16.5] },
        { type: "cut", player: "2", via: [-21.5, 16] },
      ],
    },
    {
      caption: { en: "1 throws it across to 2 for the corner three.", zh: "1 号横传给 2 号，底角三分。" },
      actions: [{ type: "pass", from: "1", to: "2" }],
    },
  ),
};
