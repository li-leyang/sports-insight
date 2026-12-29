/**
 * A legal page (privacy policy, terms) as data, so the English and Chinese versions share one layout and
 * TypeScript fails if a language is missing. Text may hold links written as `[label](https://...)`.
 */
export type LegalBlock = string | { list: string[] };

export interface LegalSection {
  /** The heading's anchor, e.g. "gmail" for /privacy#gmail. */
  id: string;
  title: string;
  blocks: LegalBlock[];
}

export interface LegalDocument {
  /** A short paragraph under the title. */
  intro: string;
  sections: LegalSection[];
}

/** When either page last changed in substance (shown under the title). */
export const LEGAL_UPDATED = "2026-12-28";

export const GOOGLE_USER_DATA_POLICY = "https://developers.google.com/terms/api-services-user-data-policy";
