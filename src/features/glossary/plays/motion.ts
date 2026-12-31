/**
 * The board's animation, as pure functions: where everyone and the ball are, and how much of each arrow is drawn,
 * at a moment of a step. The board (components/tactic-board.tsx) only draws what `frameAt` returns.
 *
 * A step's arrows trace how players got to the step's spots, so they draw in behind the players as they move and
 * stay up while the step's caption is read.
 */
import type { DefenseId, OffenseId, Play, PlayAction, PlayerId, PlayStep, Point } from "./types";

/** A player's mark, in feet on the court. */
export const PLAYER_RADIUS = 1.6;
/** The ball sits at its holder's hip, on the side away from the basket, where screens and help rarely are. */
const BALL_OFFSET: Point = [1.2, 1.2];
/** A step's moves take this long at 1x, then the board holds the step this long so its caption can be read. */
export const MOVE_MS = 1000;
export const HOLD_MS = 1600;

export const isDefense = (id: PlayerId): id is DefenseId => id.startsWith("x");

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
}

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

function quadratic(a: Point, via: Point | undefined, b: Point, t: number): Point {
  if (!via) return lerp(a, b, t);
  const u = 1 - t;
  return [u * u * a[0] + 2 * u * t * via[0] + t * t * b[0], u * u * a[1] + 2 * u * t * via[1] + t * t * b[1]];
}

/** The path's points from its start to `t` (0 to 1), as a polyline. */
function sample(a: Point, via: Point | undefined, b: Point, t: number): Point[] {
  const n = via ? 32 : 1;
  return Array.from({ length: n + 1 }, (_, i) => quadratic(a, via, b, (t * i) / n));
}

function length(points: Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distance(points[i - 1], points[i]);
  return total;
}

/** The polyline without its last `cut` feet (an empty one when it is shorter than that). */
function trimEnd(points: Point[], cut: number): Point[] {
  let left = cut;
  for (let i = points.length - 1; i > 0; i--) {
    const segment = distance(points[i - 1], points[i]);
    if (segment >= left) return [...points.slice(0, i), lerp(points[i], points[i - 1], left / segment)];
    left -= segment;
  }
  return [];
}

const trimStart = (points: Point[], cut: number) => trimEnd([...points].reverse(), cut).reverse();

/**
 * A dribble's zigzag along a polyline: a wave of `amplitude` feet every `wavelength`, ending in a straight stretch
 * for the arrowhead.
 */
function zigzag(points: Point[], amplitude = 0.55, wavelength = 1.4, tail = 1.2): Point[] {
  const total = length(points);
  const waves = Math.floor((total - tail) / (wavelength / 2));
  if (waves < 2) return points;
  const out: Point[] = [points[0]];
  let segment = 1;
  let walked = 0;
  for (let k = 1; k <= waves; k++) {
    const target = (k * wavelength) / 2;
    while (segment < points.length - 1 && walked + distance(points[segment - 1], points[segment]) < target) {
      walked += distance(points[segment - 1], points[segment]);
      segment++;
    }
    const a = points[segment - 1];
    const b = points[segment];
    const along = lerp(a, b, (target - walked) / (distance(a, b) || 1));
    const d = distance(a, b) || 1;
    const normal: Point = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
    const side = k === waves ? 0 : k % 2 === 1 ? amplitude : -amplitude;
    out.push([along[0] + normal[0] * side, along[1] + normal[1] * side]);
  }
  out.push(points[points.length - 1]);
  return out;
}

type Move = Extract<PlayAction, { type: "cut" | "dribble" | "screen" }>;

const moveOf = (step: PlayStep, id: PlayerId) =>
  step.actions.find((a): a is Move => a.type !== "pass" && a.player === id);

const spotOf = (step: PlayStep, id: PlayerId): Point => {
  const spot = step.players.find((p) => p.id === id);
  if (!spot) throw new Error(`No ${id} in step`);
  return spot.at;
};

const holderOf = (step: PlayStep): OffenseId => step.players.find((p) => p.ball)!.id as OffenseId;

/** The step before `index`; the first step's is the last one, as the board loops. */
const previousStep = (play: Play, index: number) => play.steps[(index - 1 + play.steps.length) % play.steps.length];

export interface Mark {
  key: string;
  kind: "cut" | "dribble" | "pass" | "screen";
  defense: boolean;
  /** The line, in feet. Cuts, dribbles and passes end in an arrowhead at the last point. */
  points: Point[];
  /** A screen's T: the stem from the screener and the bar across it. */
  stem?: [Point, Point];
  bar?: [Point, Point];
  opacity: number;
}

export interface Frame {
  players: { id: PlayerId; at: Point }[];
  ball: Point;
  marks: Mark[];
}

/** What the board shows `progress` (0 to 1) of the way through the moves of step `index`. */
export function frameAt(play: Play, index: number, progress: number): Frame {
  const step = play.steps[index];
  const before = previousStep(play, index);
  const t = easeInOut(clamp01(progress));

  const position = (id: PlayerId): Point => {
    const from = before.players.some((p) => p.id === id) ? spotOf(before, id) : spotOf(step, id);
    return quadratic(from, moveOf(step, id)?.via, spotOf(step, id), t);
  };
  const players = step.players.map((p) => ({ id: p.id, at: position(p.id) }));

  const passer = holderOf(before);
  const receiver = holderOf(step);
  const ballOn = (at: Point): Point => [at[0] + BALL_OFFSET[0], at[1] + BALL_OFFSET[1]];
  const ball = lerp(ballOn(position(passer)), ballOn(position(receiver)), t);

  const marks: Mark[] = [];
  step.actions.forEach((action, i) => {
    const key = `${index}-${i}`;
    if (action.type === "pass") {
      const from = position(action.from);
      const line = trimStart([from, lerp(from, position(action.to), t)], PLAYER_RADIUS + 0.3);
      const points = trimEnd(line, (PLAYER_RADIUS + 0.4) * t);
      if (length(points) > 0.6) marks.push({ key, kind: "pass", defense: false, points, opacity: 1 });
      return;
    }
    const from = spotOf(before, action.player);
    const to = spotOf(step, action.player);
    const moved = distance(from, to) > 0.5;
    const path = moved ? sample(from, action.via, to, t) : [];
    const defense = isDefense(action.player);
    if (action.type === "screen") {
      const at = position(action.player);
      const toward = action.on ? position(action.on) : (action.toward ?? to);
      const d = distance(at, toward) || 1;
      const u: Point = [(toward[0] - at[0]) / d, (toward[1] - at[1]) / d];
      const along = (k: number): Point => [at[0] + u[0] * k, at[1] + u[1] * k];
      const center = along(PLAYER_RADIUS + 0.5);
      const half: Point = [-u[1] * 1.35, u[0] * 1.35];
      marks.push({
        key,
        kind: "screen",
        defense,
        points: trimEnd(path, PLAYER_RADIUS + 0.1),
        stem: [along(PLAYER_RADIUS), center],
        bar: [
          [center[0] + half[0], center[1] + half[1]],
          [center[0] - half[0], center[1] - half[1]],
        ],
        opacity: moved ? clamp01((t - 0.55) / 0.45) : t,
      });
      return;
    }
    const line = trimEnd(path, PLAYER_RADIUS + 0.4);
    if (length(line) < 0.6) return;
    marks.push({
      key,
      kind: action.type,
      defense,
      points: action.type === "dribble" ? zigzag(line) : line,
      opacity: 1,
    });
  });

  return { players, ball, marks };
}

/** The board's clock: the step on show, how far through its moves (0 to 1) and how long it has been held. */
export interface Clock {
  step: number;
  progress: number;
  held: number;
  /** Set when a step is picked by hand while paused: its moves still play out, then the board stops. */
  finishing: boolean;
}

/** The clock `ms` later (already scaled by the speed). Holds a finished step only while playing. */
export function advance(clock: Clock, ms: number, steps: number, playing: boolean): Clock {
  if (clock.progress < 1) {
    const progress = Math.min(1, clock.progress + ms / MOVE_MS);
    return { ...clock, progress, finishing: clock.finishing && progress < 1 };
  }
  if (!playing) return clock.finishing ? { ...clock, finishing: false } : clock;
  const held = clock.held + ms;
  if (held < HOLD_MS) return { ...clock, held };
  return { step: (clock.step + 1) % steps, progress: 0, held: 0, finishing: false };
}
