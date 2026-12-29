import { describe, expect, it } from "vitest";
import {
  characterRange,
  DEFAULT_INPUT,
  lengthSeconds,
  MONOLOGUE_LENGTHS,
  NOTES_MAX,
  prepInputSchema,
  readSavedInput,
} from "@/features/prep/inputs";

const valid = { length: "2:30", tone: "studio", interviewees: ["fans", "homeBeat"] };

describe("prep form", () => {
  it("offers every 30 seconds from 1:00 to 5:00", () => {
    expect(MONOLOGUE_LENGTHS).toEqual(["1:00", "1:30", "2:00", "2:30", "3:00", "3:30", "4:00", "4:30", "5:00"]);
    expect(MONOLOGUE_LENGTHS.map(lengthSeconds)).toEqual([60, 90, 120, 150, 180, 210, 240, 270, 300]);
  });

  it("accepts a length or all, a preset tone with her words, and at least one kind of interviewee", () => {
    const parsed = prepInputSchema.parse({ ...valid, toneNote: "  upbeat  ", notes: " 训练正常 " });
    // Interviewees come back in a fixed order, once each; text is trimmed.
    expect(parsed).toEqual({
      length: "2:30",
      tone: "studio",
      toneNote: "upbeat",
      interviewees: ["homeBeat", "fans"],
      notes: "训练正常",
    });
    expect(prepInputSchema.parse({ ...valid, length: "all", interviewees: ["fans", "fans"] }).interviewees).toEqual([
      "fans",
    ]);
  });

  it("refuses lengths off the 30-second steps, unknown tones and interviewees, and none picked", () => {
    for (const bad of [
      { ...valid, length: "2:15" },
      { ...valid, length: "5:30" },
      { ...valid, tone: "shouting" },
      { ...valid, interviewees: ["coach"] },
      { ...valid, interviewees: [] },
      { ...valid, notes: "x".repeat(NOTES_MAX + 1) },
      { ...valid, toneNote: "x".repeat(201) },
      undefined,
    ]) {
      expect(prepInputSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("reads back saved inputs, or the defaults for a damaged row", () => {
    expect(readSavedInput({ ...valid, notes: "a" }).notes).toBe("a");
    expect(readSavedInput({ length: 3 })).toEqual(DEFAULT_INPUT);
    expect(prepInputSchema.safeParse(DEFAULT_INPUT).success).toBe(true);
  });

  it("aims for 200-240 Chinese characters a minute", () => {
    expect(characterRange(60)).toEqual([200, 240]);
    expect(characterRange(150)).toEqual([500, 600]);
  });
});
