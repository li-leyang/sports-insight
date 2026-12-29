import { readFileSync } from "node:fs";
import * as OpenCC from "opencc-js";
import { describe, expect, it } from "vitest";
import { privacyPolicy } from "@/features/legal/privacy";
import { termsOfUse } from "@/features/legal/terms";
import type { LegalDocument } from "@/features/legal/types";
import { EMAIL_BODY_DAYS } from "@/features/travel-import/types";
import { SENDER_QUERY } from "@/features/travel-import/parse/brands";
import { GMAIL_SCOPE } from "@/lib/google/oauth";

const toSimplified = OpenCC.Converter({ from: "t", to: "cn" });
const texts = (doc: LegalDocument) => [
  doc.intro,
  ...doc.sections.flatMap((s) => [s.title, ...s.blocks.flatMap((b) => (typeof b === "string" ? [b] : b.list))]),
];
const allText = (doc: LegalDocument) => texts(doc).join("\n");
const docs = { privacy: privacyPolicy, terms: termsOfUse };

describe("legal pages", () => {
  for (const [name, doc] of Object.entries(docs)) {
    it(`${name}: English and Chinese have the same sections, unique anchors, no em dash`, () => {
      expect(doc.zh.sections.map((s) => s.id)).toEqual(doc.en.sections.map((s) => s.id));
      const ids = doc.en.sections.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const locale of ["en", "zh"] as const) expect(allText(doc[locale])).not.toContain("\u2014");
    });

    it(`${name}: links are https or this site's own pages in the same language`, () => {
      for (const locale of ["en", "zh"] as const)
        for (const [, href] of allText(doc[locale]).matchAll(/\]\(([^)]+)\)/g))
          expect(href).toMatch(new RegExp(`^(https://|/${locale}/(privacy|terms)$)`));
    });
  }

  it("Chinese text is Simplified", () => {
    for (const doc of Object.values(docs)) for (const t of texts(doc.zh)) expect(toSimplified(t)).toBe(t);
  });

  it("states Google's Limited Use sentence word for word, with the policy link, in both languages", () => {
    const sentence =
      "The app's use and transfer of information received from Google APIs to any other app will adhere to the " +
      "[Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), " +
      "including the Limited Use requirements.";
    for (const locale of ["en", "zh"] as const) expect(allText(privacyPolicy[locale])).toContain(sentence);
  });

  it("names the AI providers pregame prep can use, and links Gemini's free-tier data use terms", () => {
    const geminiTerms = "https://aistudio.google.com/docs/terms#data-use-unpaid";
    expect(readFileSync("src/features/prep/components/prep-workbench.tsx", "utf8")).toContain(geminiTerms);
    for (const locale of ["en", "zh"] as const) {
      const text = allText(privacyPolicy[locale]);
      expect(text).toContain(geminiTerms);
      expect(text).toContain("Gemini");
      expect(text).toContain("Claude");
    }
  });

  it("matches the code: the Gmail scope, every sender read and how long email bodies are kept", () => {
    const en = allText(privacyPolicy.en);
    expect(en).toContain(GMAIL_SCOPE.split("/").pop());
    expect(en).toContain(`kept for ${EMAIL_BODY_DAYS} days`);
    expect(allText(privacyPolicy.zh)).toContain(`保留 ${EMAIL_BODY_DAYS} 天`);
    // One name in the policy for each sender domain the Gmail search reads.
    const names: Record<string, string> = {
      "aa.com": "American Airlines",
      "delta.com": "Delta",
      "united.com": "United",
      "southwest.com": "Southwest",
      "alaskaair.com": "Alaska Airlines",
      "jetblue.com": "JetBlue",
      "marriott.com": "Marriott",
      "email-marriott.com": "Marriott",
      "hilton.com": "Hilton",
      "hyatt.com": "Hyatt",
      "ihg.com": "IHG",
    };
    const domains = /from:\((.+)\)/.exec(SENDER_QUERY)![1].split(" OR ");
    for (const d of domains) {
      expect(names[d], `name the sender ${d} in the policy`).toBeDefined();
      expect(en).toContain(names[d]);
    }
  });
});
