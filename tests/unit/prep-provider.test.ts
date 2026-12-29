import { describe, expect, it } from "vitest";
import { chooseModel, DEFAULT_MODELS, modelName } from "@/features/prep/provider";

describe("prep provider choice", () => {
  it("is Gemini, with its free fallback, when only the Gemini key is set", () => {
    expect(chooseModel({ GEMINI_API_KEY: "g" })).toEqual({
      provider: "gemini",
      models: [DEFAULT_MODELS.gemini, DEFAULT_MODELS.geminiFallback],
    });
  });

  it("is Claude when only the Claude key is set, whatever the setting says", () => {
    expect(chooseModel({ ANTHROPIC_API_KEY: "a" })).toEqual({ provider: "claude", models: [DEFAULT_MODELS.claude] });
    expect(chooseModel({ ANTHROPIC_API_KEY: "a", PREP_MODEL_PROVIDER: "gemini" })?.provider).toBe("claude");
  });

  it("with both keys, follows PREP_MODEL_PROVIDER, Gemini by default", () => {
    const both = { GEMINI_API_KEY: "g", ANTHROPIC_API_KEY: "a" };
    expect(chooseModel(both)?.provider).toBe("gemini");
    expect(chooseModel({ ...both, PREP_MODEL_PROVIDER: "claude" })?.provider).toBe("claude");
    expect(chooseModel({ ...both, PREP_MODEL_PROVIDER: " Claude " })?.provider).toBe("claude");
    expect(chooseModel({ ...both, PREP_MODEL_PROVIDER: "other" })?.provider).toBe("gemini");
  });

  it("is nothing without a key", () => {
    expect(chooseModel({})).toBeUndefined();
    expect(chooseModel({ GEMINI_API_KEY: "", ANTHROPIC_API_KEY: "" })).toBeUndefined();
  });

  it("takes the model ids from the environment", () => {
    expect(
      chooseModel({ GEMINI_API_KEY: "g", PREP_GEMINI_MODEL: "gemini-x", PREP_GEMINI_FALLBACK_MODEL: "gemini-y" }),
    ).toEqual({ provider: "gemini", models: ["gemini-x", "gemini-y"] });
    expect(chooseModel({ GEMINI_API_KEY: "g", PREP_GEMINI_FALLBACK_MODEL: "none" })?.models).toEqual([
      DEFAULT_MODELS.gemini,
    ]);
    // Empty, as in .env.example, is the default.
    expect(chooseModel({ GEMINI_API_KEY: "g", PREP_GEMINI_FALLBACK_MODEL: "", PREP_GEMINI_MODEL: "" })?.models).toEqual(
      [DEFAULT_MODELS.gemini, DEFAULT_MODELS.geminiFallback],
    );
    expect(chooseModel({ GEMINI_API_KEY: "g", PREP_GEMINI_MODEL: DEFAULT_MODELS.geminiFallback })?.models).toEqual([
      DEFAULT_MODELS.geminiFallback,
    ]);
    expect(chooseModel({ ANTHROPIC_API_KEY: "a", PREP_CLAUDE_MODEL: "claude-z" })?.models).toEqual(["claude-z"]);
  });
});

describe("model names", () => {
  it("reads model ids the way people write them", () => {
    expect(modelName("gemini-helium")).toBe("Gemini Helium");
    expect(modelName("gemini-3.5-flash-lite")).toBe("Gemini 3.5 Flash-Lite");
    expect(modelName("gemini-3.8-flash")).toBe("Gemini 3.8 Flash");
    expect(modelName("claude-opus-5-5")).toBe("Claude Opus 5.5");
    expect(modelName("claude-sonnet-5")).toBe("Claude Sonnet 5");
    expect(modelName("something-else")).toBe("something-else");
  });
});
