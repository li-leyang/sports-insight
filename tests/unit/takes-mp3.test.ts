import { describe, expect, it } from "vitest";
import { frameAt, mp3Slice, offsetsAt } from "@/features/brief/takes/mp3";
import { frame, FRAME_SECONDS, mp3 } from "../support/mp3";

describe("MP3 frames", () => {
  it("reads a frame's length and duration from its header", () => {
    expect(frameAt(frame(), 0)).toEqual({ length: 417, seconds: FRAME_SECONDS });
    expect(frameAt(frame(true), 0)?.length).toBe(418);
    expect(frameAt(new Uint8Array([0xff, 0xfb, 0xf0, 0x64]), 0)).toBeUndefined(); // bitrate index 15
    expect(frameAt(new Uint8Array([0x49, 0x44, 0x33, 4]), 0)).toBeUndefined();
  });

  it("finds where the audio reaches a time, after the ID3 tag", () => {
    const buf = mp3(400, { id3: 2048 });
    const start = 10 + 2048;
    const [zero, oneSecond, end] = offsetsAt(buf, [0, 1, 1e6])!;
    expect(zero).toBe(start);
    const frames = Math.ceil(1 / FRAME_SECONDS);
    expect(oneSecond).toBeGreaterThan(start + (frames - 1) * 417);
    expect(oneSecond).toBeLessThanOrEqual(start + frames * 418);
    expect(frameAt(buf, oneSecond)).toBeDefined();
    expect(end).toBe(buf.length);
  });

  it("cuts out a stretch that starts and ends on frames", () => {
    const buf = mp3(2000);
    const clip = mp3Slice(buf, 10, 20)!;
    expect(frameAt(clip, 0)).toBeDefined();
    const seconds = (clip.length / ((417 * 2 + 418) / 3)) * FRAME_SECONDS;
    expect(seconds).toBeCloseTo(10, 0);
    expect(mp3Slice(buf, -5, 1)?.byteOffset).toBe(0);
  });

  it("gives nothing for bytes that aren't MP3, or a stretch past the end", () => {
    expect(mp3Slice(new TextEncoder().encode("<html>not audio</html>".repeat(100)), 0, 10)).toBeUndefined();
    expect(mp3Slice(mp3(10), 60, 90)).toBeUndefined();
  });
});
