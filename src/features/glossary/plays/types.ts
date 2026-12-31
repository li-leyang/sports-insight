/**
 * Animated tactic diagrams for the glossary, in coaching-board notation: offense as numbered circles, defense as
 * X marks, the ball on its holder. A play is a short list of steps; each step holds where every player ends up,
 * who has the ball and what happened on the way there (the arrows), with a one-line caption in both languages.
 *
 * Positions are in feet on an NBA half court, seen from above: x runs from the left sideline (-25) to the right
 * one (25), seen facing the basket; y from the baseline (0) to the half-court line (47). The rim's center is at
 * (0, 5.25). See court.ts.
 */

export type OffenseId = "1" | "2" | "3" | "4" | "5";
export type DefenseId = "x1" | "x2" | "x3" | "x4" | "x5";
export type PlayerId = OffenseId | DefenseId;

/** A spot on the court in feet: [x, y], see above. */
export type Point = readonly [x: number, y: number];

export interface Bilingual {
  en: string;
  zh: string;
}

export interface PlayerSpot {
  id: PlayerId;
  /** Where the player is at the end of the step. */
  at: Point;
  /** On the one player holding the ball at the end of the step. */
  ball?: true;
  /**
   * Which way the player faces at the end of the step, in degrees clockwise from facing the baseline (0, up on
   * the board; 90 faces the right sideline). Left out, it follows from the play (motion.ts, `restingFacing`):
   * the ball handler faces the rim, a screener the defender he screens, everyone else the ball.
   */
  facing?: number;
}

/**
 * What happens during a step, drawn from where players stood at the end of the previous step to where they stand
 * at the end of this one. `via` bends a path through a point (a quadratic curve), for runs around a screen.
 */
export type PlayAction =
  /** A cut or any other move without the ball, offense or defense: a solid arrow. */
  | { type: "cut"; player: PlayerId; via?: Point }
  /** The ball handler dribbling: a zigzag arrow. */
  | { type: "dribble"; player: OffenseId; via?: Point }
  /** The ball from one teammate to another: a dashed arrow. */
  | { type: "pass"; from: OffenseId; to: OffenseId }
  /**
   * A screen: a T bar at the screener, facing the defender it is set on (`on`), or a spot (`toward`) on a board
   * without defenders. When the screener moves to set it, the path is a plain line ending in the T.
   */
  | { type: "screen"; player: OffenseId; on?: DefenseId; toward?: Point; via?: Point };

export interface PlayStep {
  players: PlayerSpot[];
  actions: PlayAction[];
  caption: Bilingual;
}

export interface Play {
  /** The glossary term the diagram explains (`GlossaryTerm.id`). */
  termId: string;
  /** One sentence for screen readers, what the whole animation shows. */
  summary: Bilingual;
  /** What the diagram assumes: spacing, hand, coverage rules where coaches differ. */
  assumptions: Bilingual;
  steps: PlayStep[];
}
