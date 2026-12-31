/**
 * The sign-in page's moving background: a full court seen from above, where two made-up teams trade baskets with
 * the same pick and roll, orange going right, then blue going left. Original drawing, no league footage or marks.
 *
 * Everything moves with CSS keyframes built here once, on the server, so the page ships no animation code.
 * Positions are in feet: x from the left baseline (0) to the right one (94), y from the top sideline (0) to the
 * bottom one (50).
 */

export type Point = readonly [x: number, y: number];

export const COURT = { length: 94, width: 50 } as const;
const RIGHT_RIM: Point = [88.75, 25];
const LEFT_RIM: Point = [5.25, 25];

/** One loop, both halves (orange's possession, then blue's), in seconds: slow, so it stays in the background. */
export const LOOP_SECONDS = 28;

/** Where the five on offense stand, who has the ball, and where the ball is when it is in the air. */
interface Beat {
  /** When, as a share of one possession (0 to 1). */
  at: number;
  offense: [Point, Point, Point, Point, Point];
  /** The defense, when it isn't simply between its man and the basket (the inbound after a score). */
  defense?: [Point, Point, Point, Point, Point];
  /** Index of the player holding the ball, or the ball's spot in the air. */
  ball: number | { at: Point; lift: number };
  /** Which team the five in `offense` are: the one attacking the right basket, or the one coming back. */
  attacking: "right" | "left";
}

/**
 * Orange's possession, attacking the right basket: bring it up, a high pick and roll with the 5, the pocket pass
 * and the finish; then blue takes it out of bounds and starts back the other way. Blue's possession is the same,
 * turned around (`mirror`), so the loop meets itself where it started.
 */
const POSSESSION: Beat[] = [
  {
    at: 0,
    offense: [
      [44, 28],
      [52, 9],
      [50, 43],
      [38, 16],
      [34, 35],
    ],
    ball: 0,
    attacking: "right",
  },
  {
    at: 0.2,
    offense: [
      [63, 27],
      [74, 7],
      [86, 45],
      [73, 41],
      [76, 19],
    ],
    ball: 0,
    attacking: "right",
  },
  {
    at: 0.32,
    offense: [
      [63.5, 26],
      [75, 6],
      [87, 46],
      [73, 42],
      [65.5, 30.5],
    ],
    ball: 0,
    attacking: "right",
  },
  {
    at: 0.45,
    offense: [
      [75, 36],
      [76, 6],
      [88, 46],
      [70, 42],
      [80.5, 27.5],
    ],
    ball: 0,
    attacking: "right",
  },
  {
    at: 0.5,
    offense: [
      [76.5, 37.5],
      [76, 6.5],
      [88, 46],
      [70, 42],
      [83, 26],
    ],
    ball: { at: [80, 31.5], lift: 1.15 },
    attacking: "right",
  },
  {
    at: 0.55,
    offense: [
      [77, 38],
      [76, 7],
      [88, 45.5],
      [70.5, 41],
      [85, 25.5],
    ],
    ball: 4,
    attacking: "right",
  },
  {
    at: 0.61,
    offense: [
      [77, 37],
      [76, 8],
      [87.5, 44],
      [71, 40],
      [86.5, 25.5],
    ],
    ball: { at: RIGHT_RIM, lift: 1.4 },
    attacking: "right",
  },
  {
    at: 0.66,
    offense: [
      [76, 35],
      [75, 10],
      [86, 42],
      [72, 38],
      [86, 26],
    ],
    ball: { at: [89.5, 26.5], lift: 0.85 },
    attacking: "right",
  },
  // Blue's 5 takes it out under the basket, and its 1 comes to get it; orange runs back.
  {
    at: 0.74,
    offense: [
      [82, 34],
      [76, 12],
      [78, 43],
      [84, 18],
      [93.2, 31],
    ],
    defense: [
      [73, 33],
      [66, 13],
      [70, 40],
      [72, 30],
      [82, 29],
    ],
    ball: 4,
    attacking: "left",
  },
  {
    at: 0.8,
    offense: [
      [80, 33],
      [72, 11],
      [74, 43],
      [80, 17],
      [90, 29],
    ],
    ball: 0,
    attacking: "left",
  },
];

/** The same possession the other way round: the court turned half a turn. */
export const mirror = ([x, y]: Point): Point => [COURT.length - x, COURT.width - y];

/** A defender plays a third of the way from his man toward the basket he protects. */
function guard(man: Point, attacking: "right" | "left"): Point {
  const rim = attacking === "right" ? RIGHT_RIM : LEFT_RIM;
  return [man[0] + (rim[0] - man[0]) * 0.3, man[1] + (rim[1] - man[1]) * 0.3];
}

/** Degrees clockwise from facing up the screen, toward `to`. */
function facing(from: Point, to: Point): number {
  return (Math.atan2(to[0] - from[0], -(to[1] - from[1])) * 180) / Math.PI;
}

/** A player's pose at one beat: where he is and which way he faces. */
interface Pose {
  at: Point;
  facing: number;
}

/** The ball at one beat: where it is and how big it is drawn (bigger in the air, as if nearer the camera). */
interface BallPose {
  at: Point;
  lift: number;
}

export interface Keyframe<T> {
  /** Share of the whole loop, 0 to 1. */
  at: number;
  pose: T;
}

/** The ball on its holder's right hip, so it reads beside the figure rather than on top of it. */
function inHand(pose: Pose): Point {
  const r = (pose.facing * Math.PI) / 180;
  return [pose.at[0] + Math.cos(r) * 1.55, pose.at[1] + Math.sin(r) * 1.55];
}

/** Orange is players 0 to 4, blue 5 to 9; player i and i + 5 guard each other. */
export interface Timeline {
  players: Keyframe<Pose>[][];
  ball: Keyframe<BallPose>[];
}

/** Every player's and the ball's keyframes over the whole loop. */
export function buildTimeline(): Timeline {
  const players: Keyframe<Pose>[][] = Array.from({ length: 10 }, () => []);
  const ball: Keyframe<BallPose>[] = [];
  for (const half of [0, 1] as const) {
    // Orange has the ball in the first half, blue in the second; blue's half is orange's turned around.
    const flip = (p: Point) => (half === 0 ? p : mirror(p));
    for (const beat of POSSESSION) {
      const at = (half + beat.at) / 2;
      const attacking = half === 0 ? beat.attacking : beat.attacking === "right" ? "left" : "right";
      const offense = beat.offense.map(flip);
      const defense = beat.defense ? beat.defense.map(flip) : offense.map((man) => guard(man, attacking));
      const rim = attacking === "right" ? RIGHT_RIM : LEFT_RIM;
      const offensePoses = offense.map((p, i) => ({
        at: p,
        // The ball handler and the shooter face the basket; the rest face the ball's side of the floor.
        facing: facing(p, i === 0 || beat.ball === i ? rim : [rim[0], (p[1] + rim[1]) / 2]),
      }));
      const defensePoses = defense.map((p, i) => ({ at: p, facing: facing(p, offense[i]) }));
      // Before the inbound, the five in `offense` are orange in the first half and blue in the second.
      const orangeOnOffense = (half === 0) === (beat.attacking === "right");
      offensePoses.forEach((pose, i) => players[orangeOnOffense ? i : i + 5].push({ at, pose }));
      defensePoses.forEach((pose, i) => players[orangeOnOffense ? i + 5 : i].push({ at, pose }));
      ball.push({
        at,
        pose:
          typeof beat.ball === "number"
            ? { at: inHand(offensePoses[beat.ball]), lift: 1 }
            : { at: flip(beat.ball.at), lift: beat.ball.lift },
      });
    }
  }
  // The loop ends where it began.
  players.forEach((frames) => frames.push({ at: 1, pose: frames[0].pose }));
  ball.push({ at: 1, pose: ball[0].pose });
  // A turn takes the short way round: each angle within half a turn of the one before.
  for (const frames of players) {
    for (let i = 1; i < frames.length; i++) {
      const prev = frames[i - 1].pose.facing;
      let next = frames[i].pose.facing;
      while (next - prev > 180) next -= 360;
      while (next - prev < -180) next += 360;
      frames[i] = { at: frames[i].at, pose: { ...frames[i].pose, facing: next } };
    }
  }
  return { players, ball };
}

const num = (n: number) => String(Math.round(n * 100) / 100);
const percent = (at: number) => `${num(at * 100)}%`;

export const playerTransform = ({ at, facing: f }: Pose) =>
  `translate(${num(at[0])}px, ${num(at[1])}px) rotate(${num(f)}deg)`;
export const ballTransform = ({ at, lift }: BallPose) =>
  `translate(${num(at[0])}px, ${num(at[1])}px) scale(${num(lift)})`;

/** The keyframes for every player (`cb-p0` to `cb-p9`) and the ball (`cb-ball`). */
export function timelineCss(timeline: Timeline): string {
  const block = (name: string, frames: string[]) => `@keyframes ${name}{${frames.join("")}}`;
  return [
    ...timeline.players.map((frames, i) =>
      block(
        `cb-p${i}`,
        frames.map((f) => `${percent(f.at)}{transform:${playerTransform(f.pose)}}`),
      ),
    ),
    block(
      "cb-ball",
      timeline.ball.map((f) => `${percent(f.at)}{transform:${ballTransform(f.pose)}}`),
    ),
  ].join("");
}

/** The share of the loop the still picture shows when motion is reduced: the pocket pass, mid-air. */
export const STILL_AT = 0.25;

/** A pose between two keyframes, straight-line (the still picture lands on a keyframe anyway). */
export function poseAt<T extends Pose | BallPose>(frames: Keyframe<T>[], at: number): T {
  const next = frames.findIndex((f) => f.at >= at);
  if (next <= 0) return frames[Math.max(next, 0)].pose;
  const a = frames[next - 1];
  const b = frames[next];
  const t = (at - a.at) / (b.at - a.at);
  const mix = (p: number, q: number) => p + (q - p) * t;
  const point: Point = [mix(a.pose.at[0], b.pose.at[0]), mix(a.pose.at[1], b.pose.at[1])];
  return "facing" in a.pose
    ? ({ at: point, facing: mix(a.pose.facing, (b.pose as Pose).facing) } as T)
    : ({ at: point, lift: mix(a.pose.lift, (b.pose as BallPose).lift) } as T);
}

/** A pass or shot drawn as a faint dashed trail behind the ball: where it went and when (shares of the loop). */
export interface Trail {
  from: Point;
  to: Point;
  start: number;
  end: number;
}

/**
 * The trails: each possession's pocket pass and finish, the ball's path from one keyframe to the next. Each one
 * draws in with the ball, stays a moment and fades.
 */
export function trails(timeline: Timeline): Trail[] {
  const between = (from: number, to: number): Trail[] =>
    [0, 0.5].map((half) => ({
      from: poseAt(timeline.ball, half + from / 2).at,
      to: poseAt(timeline.ball, half + to / 2).at,
      start: half + from / 2,
      end: half + to / 2,
    }));
  return [...between(0.45, 0.55), ...between(0.55, 0.61)];
}

/** Keyframes for trail `i`: hidden, drawn in while the ball travels, held, then faded before the next play. */
export function trailCss(trail: Trail, i: number): string {
  const fade = Math.min(trail.end + 0.06, 0.995);
  const gone = Math.min(fade + 0.04, 1);
  const p = (at: number, offset: number, opacity: number) =>
    `${percent(at)}{stroke-dashoffset:${offset};opacity:${opacity}}`;
  return `@keyframes cb-t${i}{${[
    p(0, 1, 0),
    p(Math.max(trail.start - 0.001, 0), 1, 0),
    p(trail.start, 1, 1),
    p(trail.end, 0, 1),
    p(fade, 0, 1),
    p(gone, 0, 0),
    p(1, 0, 0),
  ].join("")}}`;
}
