/**
 * Finds what in a hot-list entry is about the NBA: the teams and players it names. Pure, unit tested in
 * tests/unit/trending.test.ts.
 *
 * Hot lists are short phrases ("残阵雷霆爆冷击落火箭", "Wemby", "#JAXvsDAL"), so matching works on names. A
 * strong term ("湖人", "Wembanyama", "NBA") is enough on its own. A weak term is a name that is also an
 * everyday word or belongs to another sport ("火箭" is a rocket, "Heat", "Deebo" an NFL receiver): it counts only
 * next to a second, different term, and at least one of them must name a team or player.
 */

export interface Entity {
  kind: "team" | "player";
  id: string;
}

export interface Term {
  /** As written: "Los Angeles Lakers", "湖人", "CP3". */
  text: string;
  /** The team or player it names; absent for league words ("NBA", "季后赛"). */
  entity?: Entity;
  weak?: boolean;
}

export interface Lexicon {
  /** Latin terms by their words ("los angeles lakers"), matched on whole words. */
  latin: Map<string, Term[]>;
  longest: number;
  /** Chinese terms ("湖人", "76人"), matched anywhere in the text, by their first character. */
  cjk: Map<string, Term[]>;
}

export interface NbaMatch {
  teams: string[];
  players: string[];
}

const CJK = /[\u3400-\u9fff]/;

/** Lowercase words, accents stripped, hashtags split where the case changes: "#NBAXmas Dončić" -> nba xmas doncic. */
export function words(text: string): string[] {
  return text
    .replace(/#\w+/g, (tag) => tag.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2"))
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export function lexicon(terms: Term[]): Lexicon {
  const latin = new Map<string, Term[]>();
  const cjk = new Map<string, Term[]>();
  let longest = 1;
  const seen = new Set<string>();
  for (const term of terms) {
    const key = `${term.text}|${term.entity?.kind}|${term.entity?.id}`;
    if (seen.has(key) || !term.text.trim()) continue;
    seen.add(key);
    if (CJK.test(term.text)) {
      cjk.set(term.text[0], [...(cjk.get(term.text[0]) ?? []), term]);
      continue;
    }
    const w = words(term.text);
    if (w.length === 0) continue;
    const joined = w.join(" ");
    latin.set(joined, [...(latin.get(joined) ?? []), term]);
    longest = Math.max(longest, w.length);
  }
  return { latin, longest, cjk };
}

interface Hit {
  term: Term;
  /** Where it is: in words for Latin terms, in characters for Chinese ones. */
  domain: "latin" | "cjk";
  start: number;
  end: number;
}

function find(text: string, lex: Lexicon): Hit[] {
  const hits: Hit[] = [];
  // Latin: every run of up to `longest` words, looked up whole. Chinese characters break runs.
  const w = words(text.replace(/[\u3400-\u9fff]+/g, " | "));
  for (let i = 0; i < w.length; i++)
    for (let n = 1; n <= lex.longest && i + n <= w.length; n++)
      for (const term of lex.latin.get(w.slice(i, i + n).join(" ")) ?? [])
        hits.push({ term, domain: "latin", start: i, end: i + n });
  // Chinese: at each character, the terms starting with it.
  for (let at = 0; at < text.length; at++)
    for (const term of lex.cjk.get(text[at]) ?? [])
      if (text.startsWith(term.text, at)) hits.push({ term, domain: "cjk", start: at, end: at + term.text.length });
  // A name inside a longer one is part of it: "詹姆斯" in "詹姆斯·哈登" is Harden, not LeBron.
  return hits.filter(
    (h) =>
      !hits.some(
        (o) =>
          o !== h && o.domain === h.domain && o.start <= h.start && o.end >= h.end && o.end - o.start > h.end - h.start,
      ),
  );
}

/**
 * The teams and players a hot-list entry is about, or undefined when it isn't about the NBA. On an NBA board
 * (`onBoard`) every entry is, so weak names count alone: "火箭" there is the Rockets.
 */
export function matchNba(text: string, lex: Lexicon, onBoard = false, context = ""): NbaMatch | undefined {
  const hits = find(text, lex);
  const ids = (kind: Entity["kind"]) => [
    ...new Set(hits.flatMap((h) => (h.term.entity?.kind === kind ? [h.term.entity.id] : []))),
  ];
  const found = { teams: ids("team"), players: ids("player") };
  if (onBoard || hits.some((h) => !h.term.weak)) return found;
  // Context (Google's news headlines) only backs up a name in the entry itself: "St. Paul" in a story about
  // the minimum wage doesn't make it about Chris Paul.
  if (hits.length === 0) return undefined;
  const around = context ? find(context, lex) : [];
  if (around.some((h) => !h.term.weak)) return found;
  const weak = [...hits, ...around];
  const kinds = new Set(weak.map((h) => (h.term.entity ? `${h.term.entity.kind}:${h.term.entity.id}` : h.term.text)));
  return kinds.size >= 2 && weak.some((h) => h.term.entity) ? found : undefined;
}
