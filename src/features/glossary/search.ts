/**
 * Glossary search across both languages, so "pick" finds 挡拆 and 挡拆 finds Pick-and-roll in either
 * language. Names and aliases rank above matches in explanations.
 */
import type { GlossaryTerm } from "./terms";

/** Case, width, spaces, hyphens and name dots don't matter: "pick and roll" = "Pick-and-roll", "P.J." = "PJ". */
export function normalize(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\-–_.'’·]/g, "");
}

interface Indexed {
  term: GlossaryTerm;
  names: string[];
  definitions: string[];
}

export function indexGlossary(terms: GlossaryTerm[]): Indexed[] {
  return terms.map((term) => ({
    term,
    names: [term.en.term, term.zh.term, ...(term.aliases ?? [])].map(normalize),
    definitions: [term.en.definition, term.zh.definition].map(normalize),
  }));
}

function score(entry: Indexed, query: string): number {
  if (entry.names.some((n) => n === query)) return 4;
  if (entry.names.some((n) => n.startsWith(query))) return 3;
  if (entry.names.some((n) => n.includes(query))) return 2;
  if (entry.definitions.some((d) => d.includes(query))) return 1;
  return 0;
}

/**
 * Terms matching every word of `query`, best first; ties keep glossary order. An empty query matches
 * everything. The whole query is also tried as one phrase, so "pick and roll" still finds its name.
 */
export function searchGlossary(index: Indexed[], query: string): GlossaryTerm[] {
  const words = query.trim().split(/\s+/).map(normalize).filter(Boolean);
  if (words.length === 0) return index.map((e) => e.term);
  const phrase = words.join("");
  return index
    .map((entry, order) => {
      const whole = score(entry, phrase);
      const each = words.map((w) => score(entry, w));
      const rank = whole > 0 ? whole + 4 : each.every((s) => s > 0) ? Math.min(...each) : 0;
      return { entry, order, rank };
    })
    .filter((r) => r.rank > 0)
    .sort((a, b) => b.rank - a.rank || a.order - b.order)
    .map((r) => r.entry.term);
}
