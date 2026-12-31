import { describe, expect, it } from "vitest";
import {
  buildTimeline,
  COURT,
  mirror,
  poseAt,
  STILL_AT,
  timelineCss,
  trailCss,
  trails,
} from "@/features/auth/court-backdrop";

const timeline = buildTimeline();

describe("sign-in court backdrop", () => {
  it("has ten players and a ball, each looping back to where it started", () => {
    expect(timeline.players).toHaveLength(10);
    for (const frames of [...timeline.players, timeline.ball]) {
      expect(frames[0].at).toBe(0);
      expect(frames.at(-1)!.at).toBe(1);
      expect(frames.at(-1)!.pose.at).toEqual(frames[0].pose.at);
      // In order, so every keyframe percentage is a step forward.
      frames.slice(1).forEach((f, i) => expect(f.at).toBeGreaterThan(frames[i].at));
    }
  });

  it("keeps everyone on the floor, give or take the inbounder's step out of bounds", () => {
    for (const frames of timeline.players) {
      for (const { pose } of frames) {
        expect(pose.at[0]).toBeGreaterThanOrEqual(0);
        expect(pose.at[0]).toBeLessThanOrEqual(COURT.length);
        expect(pose.at[1]).toBeGreaterThanOrEqual(0);
        expect(pose.at[1]).toBeLessThanOrEqual(COURT.width);
      }
    }
  });

  it("plays blue's possession as orange's turned around", () => {
    const orange = timeline.players[0];
    const blue = timeline.players[5];
    const half = orange.length / 2;
    for (let i = 0; i < Math.floor(half); i++) {
      expect(blue[i + Math.floor(half)].pose.at[0]).toBeCloseTo(mirror(orange[i].pose.at)[0], 5);
    }
  });

  it("turns players the short way round", () => {
    for (const frames of timeline.players) {
      frames
        .slice(1)
        .forEach((f, i) => expect(Math.abs(f.pose.facing - frames[i].pose.facing)).toBeLessThanOrEqual(180));
    }
  });

  it("shows the pocket pass in the air for the still picture", () => {
    const ball = poseAt(timeline.ball, STILL_AT);
    expect(ball.lift).toBeGreaterThan(1);
  });

  it("writes keyframes for every player, the ball and each trail", () => {
    const css = timelineCss(timeline);
    for (let i = 0; i < 10; i++) expect(css).toContain(`@keyframes cb-p${i}{0%{transform:translate(`);
    expect(css).toContain("@keyframes cb-ball{");
    const passes = trails(timeline);
    expect(passes).toHaveLength(4);
    passes.forEach((p, i) => {
      expect(p.end).toBeGreaterThan(p.start);
      expect(trailCss(p, i)).toMatch(new RegExp(`^@keyframes cb-t${i}\\{0%\\{stroke-dashoffset:1;opacity:0\\}`));
    });
  });
});
