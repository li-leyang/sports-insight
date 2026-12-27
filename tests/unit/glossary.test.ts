import * as OpenCC from "opencc-js";
import { describe, expect, it } from "vitest";
import { indexGlossary, normalize, searchGlossary } from "@/features/glossary/search";
import { GLOSSARY, GLOSSARY_CATEGORIES } from "@/features/glossary/terms";

const toSimplified = OpenCC.Converter({ from: "t", to: "cn" });
const index = indexGlossary(GLOSSARY);
const find = (q: string) => searchGlossary(index, q).map((t) => t.id);

describe("glossary data", () => {
  it("has unique ids and a term in every category", () => {
    const ids = GLOSSARY.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of GLOSSARY_CATEGORIES)
      expect(
        GLOSSARY.some((t) => t.category === c),
        c,
      ).toBe(true);
  });

  it("every term has both languages filled in, in Simplified Chinese, without em dashes", () => {
    for (const t of GLOSSARY) {
      for (const text of [t.en.term, t.en.definition, t.zh.term, t.zh.definition]) {
        expect(text.trim(), t.id).not.toBe("");
        expect(text, t.id).not.toContain("—");
      }
      expect(toSimplified(t.zh.term), t.id).toBe(t.zh.term);
      expect(toSimplified(t.zh.definition), t.id).toBe(t.zh.definition);
      expect(t.zh.definition, t.id).toMatch(/[一-鿿]/);
    }
  });

  it("no two terms share a name in either language", () => {
    for (const lang of ["en", "zh"] as const) {
      const names = GLOSSARY.map((t) => normalize(t[lang].term));
      expect(
        names.filter((n, i) => names.indexOf(n) !== i),
        lang,
      ).toEqual([]);
    }
  });
});

describe("glossary search", () => {
  it("an empty query returns everything in order", () => {
    expect(find("  ")).toEqual(GLOSSARY.map((t) => t.id));
  });

  it("finds a term from either language and ignores case, spaces and hyphens", () => {
    const pnr = GLOSSARY.find((t) => t.zh.term === "挡拆")!.id;
    expect(find("挡拆")[0]).toBe(pnr);
    expect(find("Pick and roll")[0]).toBe(pnr);
    expect(find("PICK-AND-ROLL")[0]).toBe(pnr);
    expect(find("pick")).toContain(pnr);
  });

  it("ranks a name match above a match in an explanation", () => {
    const results = searchGlossary(index, "zone");
    expect(normalize(`${results[0].en.term} ${results[0].aliases?.join(" ") ?? ""}`)).toContain("zone");
  });

  it("needs every word to match and returns nothing for gibberish", () => {
    expect(find("qqqzzz")).toEqual([]);
    expect(find("pick qqqzzz")).toEqual([]);
  });
});
