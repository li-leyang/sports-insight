import { describe, expect, it } from "vitest";
import { checkCount, chunkParagraphs, numbered, readNumbered, splitParagraphs } from "@/features/postgame/paragraphs";
import { translateMessage } from "@/features/postgame/translate-prompt";

describe("an answer's paragraphs", () => {
  it("splits at blank lines, else at line breaks, tidying spaces", () => {
    expect(splitParagraphs("  Um, yeah.\n\n\nYou know  what,\nit was big.  ")).toEqual([
      "Um, yeah.",
      "You know what, it was big.",
    ]);
    expect(splitParagraphs("First thought.\nSecond thought.")).toEqual(["First thought.", "Second thought."]);
    expect(splitParagraphs("\n \n")).toEqual([]);
  });

  it("splits a long paragraph at sentence ends", () => {
    const sentence = "We just kept fighting, you know, every possession mattered out there tonight. ";
    const long = sentence.repeat(20).trim();
    const parts = splitParagraphs(long);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= 700 && p.endsWith("tonight."))).toBe(true);
    expect(parts.join(" ")).toBe(long);
  });

  it("chunks for the model by count and size, in order", () => {
    const ps = Array.from({ length: 14 }, (_, i) => `Paragraph ${i + 1}.`);
    expect(chunkParagraphs(ps).map((c) => c.length)).toEqual([6, 6, 2]);
    const big = ["a".repeat(1500), "b".repeat(1500), "c".repeat(100)];
    expect(chunkParagraphs(big).map((c) => c.length)).toEqual([1, 2]);
  });

  it("numbers paragraphs and reads a numbered translation back as it streams", () => {
    expect(numbered(["One.", "Two."])).toBe("[[1]] One.\n\n[[2]] Two.");
    expect(readNumbered("[[1]] 嗯，是的。\n\n[[2]] 你知道")).toEqual([
      { n: 1, text: "嗯，是的。" },
      { n: 2, text: "你知道" },
    ]);
  });

  it("checks the paragraph count, so the columns map one to one", () => {
    expect(checkCount("[[1]] 一\n\n[[2]] 二", 2)).toEqual(["一", "二"]);
    expect(checkCount("[[1]] 一二", 2)).toBeUndefined();
    expect(checkCount("[[1]] 一\n[[2]] 二\n[[3]] 三", 2)).toBeUndefined();
    expect(checkCount("[[2]] 二\n[[1]] 一", 2)).toBeUndefined();
    expect(checkCount("[[1]] 一\n[[2]]", 2)).toBeUndefined();
  });

  it("gives the translator the site's Chinese names and the paragraph count", () => {
    const message = translateMessage(
      ["Book was unreal."],
      { players: [{ en: "Devin Booker", zh: "德文·布克" }], teams: [{ en: "Phoenix Suns", zh: "菲尼克斯太阳" }] },
      "Dejounte Murray",
    );
    expect(message).toContain("Phoenix Suns = 菲尼克斯太阳\nDevin Booker = 德文·布克");
    expect(message).toContain("说话的人：Dejounte Murray");
    expect(message).toContain("段落数：1");
    expect(message).toContain("[[1]] Book was unreal.");
  });
});
