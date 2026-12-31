/**
 * An NBA half court to scale, in feet (see types.ts for the axes). Measurements from the NBA rule book, Rule 1:
 * the court is 94 by 50 feet; the rim's center is 5.25 feet from the baseline and the backboard 4; the lane is
 * 16 feet wide and its free-throw line 19 feet from the baseline, with a 6-foot circle; the three-point line is
 * 23.75 feet from the rim's center, 22 in the corners; the restricted area is a 4-foot arc.
 */

export const COURT = {
  /** Half the court's width: sidelines at -25 and 25. */
  halfWidth: 25,
  /** Baseline (0) to the half-court line. */
  length: 47,
  rim: { x: 0, y: 5.25, radius: 0.75 },
  backboard: { y: 4, halfWidth: 3 },
  lane: { halfWidth: 8, length: 19 },
  freeThrowCircle: 6,
  threePoint: { radius: 23.75, corner: 22 },
  restrictedArea: 4,
  centerCircle: 6,
} as const;

/** How far from the baseline the corner three's straight line meets the arc. */
export const THREE_POINT_BREAK_Y = COURT.rim.y + Math.sqrt(COURT.threePoint.radius ** 2 - COURT.threePoint.corner ** 2);

/** The board's frame: the court and a little margin, for the SVG's viewBox and the aspect ratio it reserves. */
export const BOARD = { x: -25.75, y: -0.75, width: 51.5, height: 48.5 } as const;

/** Feet between the centers of two players before their marks touch on the board. */
export const MIN_SPACING = 2.6;

export function inBounds([x, y]: readonly [number, number]): boolean {
  return Math.abs(x) <= COURT.halfWidth && y >= 0 && y <= COURT.length;
}
