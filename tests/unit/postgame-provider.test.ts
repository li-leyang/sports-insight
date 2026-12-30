import { describe, expect, it } from "vitest";
import { POSTGAME_DEFAULTS, postgameModels } from "@/features/postgame/provider";

describe("post-game models", () => {
  it("needs a Gemini key", () => {
    expect(postgameModels("questions", {})).toEqual([]);
  });

  it("writes questions with the fastest model first and another taking over", () => {
    expect(postgameModels("questions", { GEMINI_API_KEY: "k" })).toEqual([...POSTGAME_DEFAULTS.questions]);
    expect(postgameModels("translate", { GEMINI_API_KEY: "k" })).toEqual([...POSTGAME_DEFAULTS.translate]);
    expect(postgameModels("transcribe", { GEMINI_API_KEY: "k" })[0]).toBe("gemini-transcribe-1");
  });

  it("takes overrides, and none for no fallback", () => {
    expect(
      postgameModels("questions", {
        GEMINI_API_KEY: "k",
        POSTGAME_GEMINI_MODEL: "m1",
        POSTGAME_GEMINI_FALLBACK_MODEL: "none",
      }),
    ).toEqual(["m1"]);
    expect(
      postgameModels("translate", {
        GEMINI_API_KEY: "k",
        POSTGAME_TRANSLATE_MODEL: " gemini-3.5-flash-lite ",
        POSTGAME_TRANSLATE_FALLBACK_MODEL: "gemini-3.5-flash-lite",
      }),
    ).toEqual(["gemini-3.5-flash-lite"]);
  });
});
