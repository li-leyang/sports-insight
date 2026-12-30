import { describe, expect, it } from "vitest";
import { POSTGAME_DEFAULTS, postgameModels } from "@/features/postgame/provider";

describe("post-game models", () => {
  it("needs a Gemini key", () => {
    expect(postgameModels("questions", {})).toEqual([]);
  });

  it("has a chain for each task: two fast ones for questions, three for the rest", () => {
    const env = { GEMINI_API_KEY: "k" };
    expect(postgameModels("questions", env)).toEqual(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
    expect(postgameModels("translate", env)).toEqual([
      "gemini-helium",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
    ]);
    expect(postgameModels("transcribe", env)).toEqual([
      "gemini-transcribe-1",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
    ]);
    expect(postgameModels("questions", env)).toEqual([...POSTGAME_DEFAULTS.questions]);
  });

  it("takes overrides: a model, a list of fallbacks, or none", () => {
    expect(
      postgameModels("questions", {
        GEMINI_API_KEY: "k",
        POSTGAME_GEMINI_MODEL: "m1",
        POSTGAME_GEMINI_FALLBACK_MODEL: "none",
      }),
    ).toEqual(["m1"]);
    expect(
      postgameModels("transcribe", {
        GEMINI_API_KEY: "k",
        POSTGAME_TRANSCRIBE_FALLBACK_MODEL: " m2, m3 ,, ",
      }),
    ).toEqual(["gemini-transcribe-1", "m2", "m3"]);
  });

  it("tries each model once", () => {
    expect(
      postgameModels("translate", {
        GEMINI_API_KEY: "k",
        POSTGAME_TRANSLATE_MODEL: " gemini-3.5-flash-lite ",
        POSTGAME_TRANSLATE_FALLBACK_MODEL: "gemini-3.5-flash-lite,gemini-3.1-flash-lite",
      }),
    ).toEqual(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
  });
});
