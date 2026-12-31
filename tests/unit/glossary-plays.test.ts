import * as OpenCC from "opencc-js";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { inBounds, MIN_SPACING } from "@/features/glossary/plays/court";
import { PLAYS } from "@/features/glossary/plays";
import { ANIMATED_TERMS } from "@/features/glossary/plays/ids";
import { advance, frameAt, HOLD_MS, MOVE_MS, PLAYER_RADIUS, restingFacing } from "@/features/glossary/plays/motion";
import type { Play, PlayerId, PlayStep, Point } from "@/features/glossary/plays/types";
import { GLOSSARY } from "@/features/glossary/terms";

const toSimplified = OpenCC.Converter({ from: "t", to: "cn" });

const OFFENSE = ["1", "2", "3", "4", "5"] as const;
const DEFENSE = ["x1", "x2", "x3", "x4", "x5"] as const;
/** A player who moves less than this has stood still; more, and the step must draw how he moved. */
const STILL = 0.5;

const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

const point = z
  .tuple([z.number(), z.number()])
  .refine((p) => inBounds(p), { message: "off the half court (x -25 to 25, y 0 to 47)" });

const caption = z.object({
  en: z
    .string()
    .min(1)
    .max(130, "a caption is one line")
    .refine((s) => !s.includes("—"), "no em dashes"),
  zh: z
    .string()
    .min(1)
    .max(60, "a caption is one line")
    .refine((s) => !s.includes("—"), "no em dashes")
    .refine((s) => /[一-鿿]/.test(s), "in Chinese")
    .refine((s) => toSimplified(s) === s, "in Simplified Chinese"),
});

const prose = z.object({
  en: z
    .string()
    .min(1)
    .refine((s) => !s.includes("—"), "no em dashes"),
  zh: z
    .string()
    .min(1)
    .refine((s) => !s.includes("—"), "no em dashes")
    .refine((s) => toSimplified(s) === s, "in Simplified Chinese"),
});

const offenseId = z.enum(OFFENSE);
const defenseId = z.enum(DEFENSE);
const playerId = z.union([offenseId, defenseId]);

const action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("cut"), player: playerId, via: point.optional() }),
  z.object({ type: z.literal("dribble"), player: offenseId, via: point.optional() }),
  z.object({ type: z.literal("pass"), from: offenseId, to: offenseId }),
  z.object({
    type: z.literal("screen"),
    player: offenseId,
    on: defenseId.optional(),
    toward: point.optional(),
    via: point.optional(),
  }),
]);

/** A step on its own: who is on the floor, and that one attacker has the ball. */
const step = z
  .object({
    players: z.array(
      z.object({
        id: playerId,
        at: point,
        ball: z.literal(true).optional(),
        facing: z.number().min(-180).max(360).optional(),
      }),
    ),
    actions: z.array(action),
    caption,
  })
  .superRefine((s, ctx) => {
    const ids = s.players.map((p) => p.id);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", message: `a player twice: ${ids}` });
    if (!OFFENSE.every((id) => ids.includes(id))) ctx.addIssue({ code: "custom", message: "not all 5 attackers" });
    const defenders = ids.filter((id) => id.startsWith("x"));
    if (defenders.length !== 0 && defenders.length !== 5)
      ctx.addIssue({ code: "custom", message: `defense shown, but ${defenders.length} defenders, not 5` });
    const holders = s.players.filter((p) => p.ball);
    if (holders.length !== 1)
      ctx.addIssue({ code: "custom", message: `${holders.length} players with the ball, not exactly 1` });
    else if (holders[0].id.startsWith("x")) ctx.addIssue({ code: "custom", message: "a defender has the ball" });
    for (const [i, a] of s.players.entries())
      for (const b of s.players.slice(i + 1))
        if (distance(a.at, b.at) < MIN_SPACING)
          ctx.addIssue({
            code: "custom",
            message: `${a.id} and ${b.id} overlap (${distance(a.at, b.at).toFixed(2)} ft)`,
          });
  });

const holderOf = (s: PlayStep) => s.players.find((p) => p.ball)!.id;
const spot = (s: PlayStep, id: PlayerId) => s.players.find((p) => p.id === id)?.at;

/** A play: its term, and every step following from the one before. */
const playSchema = z
  .object({
    termId: z.string().refine((id) => GLOSSARY.some((t) => t.id === id), "not a glossary term"),
    summary: prose,
    assumptions: prose,
    steps: z.array(step).min(3).max(6),
  })
  .superRefine((play, ctx) => {
    const issue = (i: number, message: string) => ctx.addIssue({ code: "custom", path: ["steps", i], message });
    const withDefense = play.steps.map((s) => s.players.some((p) => p.id.startsWith("x")));
    if (new Set(withDefense).size > 1) issue(0, "defense shown in some steps only");
    if (play.steps[0].actions.length > 0) issue(0, "the first step is the setup: no actions");

    play.steps.forEach((s, i) => {
      if (i === 0) return;
      const before = play.steps[i - 1] as PlayStep;
      const now = s as PlayStep;
      const passes = s.actions.filter((a) => a.type === "pass");
      const was = holderOf(before);
      const is = holderOf(now);
      if (passes.length > 1) issue(i, "more than one pass in a step");
      if (was !== is && passes.length === 0) issue(i, `the ball goes from ${was} to ${is} without a pass`);
      for (const pass of passes) {
        if (pass.from === pass.to) issue(i, `${pass.from} passes to himself`);
        if (pass.from !== was) issue(i, `${pass.from} passes, but ${was} had the ball`);
        if (pass.to !== is) issue(i, `the pass goes to ${pass.to}, but ${is} has the ball after it`);
      }

      const movers = s.actions.filter((a) => a.type !== "pass");
      const moved = (id: PlayerId) => {
        const [from, to] = [spot(before, id), spot(now, id)];
        return !!from && !!to && distance(from, to) > STILL;
      };
      for (const p of s.players) {
        const moves = movers.filter((a) => a.player === p.id);
        if (moves.length > 1) issue(i, `${p.id} has ${moves.length} moves`);
        if (moved(p.id) && moves.length === 0) issue(i, `${p.id} moves without an arrow`);
      }
      for (const a of movers) {
        if (!spot(now, a.player)) issue(i, `${a.player} is not on the floor`);
        else if (a.type !== "screen" && !moved(a.player)) issue(i, `${a.type} by ${a.player}, who doesn't move`);
        if (a.type === "dribble" && (a.player !== was || a.player !== is))
          issue(i, `${a.player} dribbles without the ball`);
        if (a.type === "screen") {
          if (withDefense[i] ? !a.on || !spot(now, a.on) : !a.toward)
            issue(i, `${a.player}'s screen needs ${withDefense[i] ? "a defender (on)" : "a spot (toward)"} to face`);
        }
      }
    });
  });

describe("glossary tactic diagrams", () => {
  it("has a diagram for each animated term and a badge for each diagram", () => {
    expect(new Set(Object.keys(PLAYS))).toEqual(ANIMATED_TERMS);
    for (const [id, play] of Object.entries(PLAYS)) expect(play.termId).toBe(id);
  });

  it.each(Object.values(PLAYS).map((play) => [play.termId, play] as const))(
    "%s follows the schema: players in bounds, 5 a side, one ball, passes to a teammate",
    (_, play) => {
      const parsed = playSchema.safeParse(play);
      expect(parsed.success ? [] : parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`)).toEqual([]);
    },
  );

  it("the schema catches a broken step", () => {
    const base = PLAYS["pick-and-roll"];
    const broken = (edit: (play: Play) => void) => {
      const play = structuredClone(base) as Play;
      edit(play);
      return playSchema.safeParse(play).success;
    };
    expect(broken(() => {})).toBe(true);
    expect(broken((p) => p.steps[1].players.pop())).toBe(false);
    expect(broken((p) => (p.steps[1].players[1].ball = true))).toBe(false);
    expect(broken((p) => (p.steps[1].players[0].at = [26, 30]))).toBe(false);
    expect(broken((p) => (p.steps[3].actions = [{ type: "cut", player: "5" }]))).toBe(false);
    expect(
      broken(
        (p) =>
          (p.steps[3].actions = [
            { type: "cut", player: "5" },
            { type: "pass", from: "1", to: "1" },
          ]),
      ),
    ).toBe(false);
    expect(broken((p) => (p.steps[2].actions = p.steps[2].actions.slice(1)))).toBe(false);
  });
});

describe("tactic board motion", () => {
  const play = PLAYS["drop-coverage"];

  it("starts a step where the last one ended and ends it on the step's spots", () => {
    for (let i = 0; i < play.steps.length; i++) {
      const before = play.steps[(i - 1 + play.steps.length) % play.steps.length];
      const start = frameAt(play, i, 0);
      const end = frameAt(play, i, 1);
      for (const p of play.steps[i].players) {
        expect(start.players.find((q) => q.id === p.id)!.at).toEqual(spot(before, p.id));
        expect(end.players.find((q) => q.id === p.id)!.at).toEqual(p.at);
      }
    }
  });

  it("carries the ball from passer to receiver, and draws the step's arrows when it ends", () => {
    const roll = PLAYS["pick-and-roll"];
    const last = roll.steps.length - 1;
    const receiver = roll.steps[last].players.find((p) => p.ball)!.at;
    const { ball, marks } = frameAt(roll, last, 1);
    expect(distance(ball, receiver)).toBeLessThan(PLAYER_RADIUS + 1);
    expect(marks.map((m) => m.kind).sort()).toEqual(["cut", "pass"]);
    expect(frameAt(roll, 0, 1).marks).toEqual([]);
  });

  it("moves for a second, holds, then goes to the next step and loops", () => {
    let clock = { step: 0, progress: 0, held: 0, finishing: false };
    clock = advance(clock, MOVE_MS / 2, 4, true);
    expect(clock.progress).toBe(0.5);
    clock = advance(clock, MOVE_MS / 2, 4, true);
    expect(clock.progress).toBe(1);
    expect(advance(clock, HOLD_MS, 4, false)).toEqual(clock);
    expect(advance(clock, HOLD_MS, 4, true).step).toBe(1);
    expect(advance({ ...clock, step: 3 }, HOLD_MS, 4, true).step).toBe(0);
  });

  it("faces players by default: the ball handler the rim, a screener his defender, the rest the ball", () => {
    const roll = PLAYS["pick-and-roll"];
    // The setup: 1 at the top faces the rim (straight up the board), 4 on the left wing turns right toward 1.
    expect(restingFacing(roll.steps[0], "1")).toBeCloseTo(0);
    expect(restingFacing(roll.steps[0], "4")).toBeGreaterThan(90);
    const drop = PLAYS["drop-coverage"];
    // 5's screen faces x1, to his left; x1 faces the ball, below him.
    expect(restingFacing(drop.steps[1], "5")).toBeCloseTo(-90 + (Math.atan2(1, 3.5) * 180) / Math.PI, 0);
    expect(Math.abs(restingFacing(drop.steps[1], "x1"))).toBeCloseTo(180);
    // Data can set it.
    const turned = structuredClone(drop) as Play;
    turned.steps[1].players[0].facing = 45;
    expect(restingFacing(turned.steps[1], "1")).toBe(45);
  });

  it("turns a runner toward where he runs, puts the ball in a hand, and plants the screener", () => {
    const roll = PLAYS["pick-and-roll"];
    // Mid-roll, 5 runs down the board toward the rim: he faces up it, away from the ball behind him.
    const mid = frameAt(roll, 2, 0.5).players.find((p) => p.id === "5")!;
    expect(Math.abs(mid.facing)).toBeLessThan(45);
    const held = frameAt(roll, 0, 1);
    const one = held.players.find((p) => p.id === "1")!;
    expect(distance(held.ballInHand, one.at)).toBeLessThan(2);
    const screen = frameAt(PLAYS["drop-coverage"], 1, 1).players.find((p) => p.id === "5")!;
    expect(screen.wide).toBe(true);
    // The defender on the ball has his arms out.
    expect(frameAt(PLAYS["drop-coverage"], 0, 1).players.find((p) => p.id === "x1")!.arms).toBe(true);
    // The screen lands with a pulse, gone by the time the step is read.
    expect(frameAt(PLAYS["drop-coverage"], 1, 0.85).pulses).toHaveLength(1);
    expect(frameAt(PLAYS["drop-coverage"], 1, 1).pulses).toHaveLength(0);
  });
});
