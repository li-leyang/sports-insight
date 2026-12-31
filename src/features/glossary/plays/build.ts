/**
 * Helpers for writing a play: each step lists only who moved, and the rest stay where they were. The result is a
 * plain `Play` with every player's spot in every step, checked like any other (tests/unit/glossary-plays.test.ts).
 */
import type { Bilingual, OffenseId, PlayAction, PlayerId, PlayerSpot, PlayStep, Point } from "./types";

type Spots = Partial<Record<PlayerId, Point>>;

interface Setup {
  caption: Bilingual;
  /** Everyone on the floor, in drawing order. */
  at: Spots;
  ball: OffenseId;
}

interface Beat {
  caption: Bilingual;
  /** Where the players who moved end up. */
  at?: Spots;
  actions: PlayAction[];
  /** Which way someone faces at the end of this step, when the default would be wrong (see PlayerSpot.facing). */
  facing?: Partial<Record<PlayerId, number>>;
}

/**
 * The steps of a play from its setup and what happens next: who moved and the arrows. The ball goes to whoever a
 * step's pass goes to.
 */
export function steps(setup: Setup, ...beats: Beat[]): PlayStep[] {
  const order = Object.keys(setup.at) as PlayerId[];
  let spots: Spots = { ...setup.at };
  let ball: OffenseId = setup.ball;
  const step = (caption: Bilingual, actions: PlayAction[], facing: Beat["facing"] = {}): PlayStep => ({
    caption,
    actions,
    players: order.map((id): PlayerSpot => ({
      id,
      at: spots[id]!,
      ...(id === ball ? { ball: true as const } : {}),
      ...(facing[id] === undefined ? {} : { facing: facing[id] }),
    })),
  });
  const out = [step(setup.caption, [])];
  for (const beat of beats) {
    spots = { ...spots, ...beat.at };
    const pass = beat.actions.findLast((a) => a.type === "pass");
    if (pass?.type === "pass") ball = pass.to;
    out.push(step(beat.caption, beat.actions, beat.facing));
  }
  return out;
}

/**
 * The high pick-and-roll the PnR boards share: 1 up top, 5 at the right elbow, 2 and 3 in the corners, 4 on the
 * left wing, each defender between his man and the rim (the weak side sagging).
 */
export const HIGH_PNR: Spots = {
  "1": [0, 33],
  "2": [22.5, 3],
  "3": [-22.5, 3],
  "4": [-18, 23],
  "5": [8, 19.5],
  x1: [0, 29.5],
  x2: [19.5, 5.5],
  x3: [-18.5, 6.5],
  x4: [-14.5, 20],
  x5: [5, 16.5],
};

export const HIGH_PNR_SETUP: Bilingual = {
  en: "Setup: 1 has the ball up top, 5 at the right elbow; each defender is between his man and the rim.",
  zh: "落位：1 号弧顶持球，5 号在右肘区；每名防守人站在对位球员和篮筐之间。",
};
