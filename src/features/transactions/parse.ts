/**
 * Reads ESPN's one-line transaction notes ("Signed G Blake Wesley to a 10-day contract. Waived F Jay Huff")
 * into structured sentences, so they can be shown in Chinese with Chinese names and linked to player and
 * team pages. ESPN writes them by hand, so anything outside the usual grammar is left as it is (`undefined`)
 * and shown in English. Pure, unit tested in tests/unit/transactions.test.ts against a year of real notes.
 */

export type Kind = "signing" | "release" | "trade" | "gLeague" | "staff" | "other";

/** A person in a note: a player (with position) or staff. `id` is the ESPN id, when the name is known. */
export interface Person {
  name: string;
  position?: string;
  id?: string;
  /** Headshot URL, filled in by the app for players ESPN has a photo of. */
  photo?: string;
}

/** Something that changes hands: a player, a draft pick, draft considerations, cash or draft rights. */
export type Asset =
  | { kind: "person"; person: Person }
  | {
      kind: "pick";
      year?: number;
      round?: 1 | 2;
      /** "three second-round picks" */
      count?: number;
      unprotected?: boolean;
      number?: number;
      future?: boolean;
      swap?: boolean;
      via?: string;
    }
  | { kind: "considerations"; future?: boolean }
  | { kind: "cash" }
  | { kind: "rights"; person: Person };

/** A contract, as the notes name them. `years` for "two-year", and so on. */
export interface Contract {
  type:
    | "standard"
    | "twoWay"
    | "tenDay"
    | "restOfSeason"
    | "rookie"
    | "extension"
    | "veteranExtension"
    | "rookieExtension"
    | "multiyear"
    | "multiyearExtension"
    | "exhibit10"
    | "nba";
  years?: number;
  max?: boolean;
}

/** A team named in a note, e.g. "from Cleveland"; `id` when it is an NBA team. */
export interface TeamRef {
  name: string;
  id?: string;
}

export type Sentence =
  | { verb: "waived" | "released" | "claimed"; people: Person[] }
  | { verb: "signed" | "reSigned"; deals: { people: Person[]; contract?: Contract }[] }
  | { verb: "converted"; people: Person[]; contract: Contract }
  | { verb: "assigned" | "recalled"; people: Person[]; club?: string }
  | { verb: "option"; people: Person[]; year: 3 | 4 }
  | { verb: "coachExtended"; person: Person }
  | { verb: "acquired"; get: Asset[]; from?: TeamRef; give?: Asset[]; multiTeam?: boolean }
  | { verb: "traded"; give: Asset[]; to: TeamRef; get?: Asset[] }
  | { verb: "hired" | "fired"; person: Person; role: "headCoach" };

export interface Resolvers {
  /** ESPN id of a player by English name, when known. */
  player: (name: string) => string | undefined;
  /** ESPN id of an NBA team by how a note names it ("Cleveland", "the L.A. Clippers"). */
  team: (name: string) => string | undefined;
}

const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };

/** Typos and spellings seen in ESPN's notes. */
const FIXES: [RegExp, string][] = [
  [/^Singed\b/, "Signed"],
  [/^re-signed\b/, "Re-signed"],
  [/^Resigned\b/, "Re-signed"],
  [/^Reacalled\b/, "Recalled"],
  [/^Dismissed\b/, "Fired"],
  [/\b(?:twpo-way|two-eay|tw0-way)\b/g, "two-way"],
  [/\bcontrac$/, "contract"],
  [/\bG-League\b/g, "G League"],
  [/\bto a contract for the remainder of the season$/, "to a rest-of-season contract"],
  // "Signed forward Cam Whitmore": positions written out.
  [/^(\w[\w-]*\s+)(guard|forward|center)\s+(?=[A-Z])/i, "$1POSITION:$2 "],
];

const WORD_POSITIONS: Record<string, string> = { guard: "G", forward: "F", center: "C" };

/** The sentences of a note: "A. B" is two; "Jr. Smith" and "L.A." are not sentence ends. */
export function sentences(note: string): string[] {
  return note
    .trim()
    .split(/(?<=[a-z0-9)])\.\s+(?=[A-Z])/)
    .map((s) => s.trim().replace(/\.$/, ""))
    .filter(Boolean)
    .map((s) => FIXES.reduce((text, [from, to]) => text.replace(from, to), s))
    .map((s) => s.replace(/POSITION:(\w+) /, (_, word: string) => `${WORD_POSITIONS[word.toLowerCase()]} `));
}

const POSITION = String.raw`(?:G|F|C|PG|SG|SF|PF|G-F|F-G|F-C|C-F|G\/F|F\/G|F\/C|C\/F)`;
const POSITIONS = new RegExp(String.raw`^(${POSITION})(s?)\s+(.+)$`);
/** A name: capitalized words, with apostrophes, hyphens, periods and suffixes ("D'Angelo", "Jr.", "III"). */
const NAME = /^\p{Lu}[\p{L}'’.-]*(?:\s+(?:\p{Lu}[\p{L}'’.-]*|de|van|der|la|le|di|da))*$/u;

/** "A, B and C", "A and B", "A, B, and C" into their parts; keeps "Jr." with its name. */
function list(text: string): string[] {
  return text
    .replace(/,\s+(Jr\.?|Sr\.?|II|III|IV)\b/g, " $1")
    .split(/,\s+(?:and\s+)?|\s+and\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** People, where a plural position ("Gs A and B") covers the names after it until the next position. */
function people(text: string, resolve: Resolvers): Person[] | undefined {
  const out: Person[] = [];
  let shared: string | undefined;
  for (const part of list(text)) {
    const m = part.match(POSITIONS);
    const position = m ? m[1] : shared;
    const name = (m ? m[3] : part).trim();
    if (m) shared = m[2] ? m[1] : undefined;
    if (!NAME.test(name)) return undefined;
    out.push({ name, position, id: resolve.player(name) });
  }
  return out.length ? out : undefined;
}

function asset(text: string, resolve: Resolvers): Asset | undefined {
  const t = text.trim().replace(/^(?:a|an|the)\s+/i, "");
  if (/^(?:future\s+)?draft considerations?$/i.test(t))
    return { kind: "considerations", future: /^future/i.test(t) || undefined };
  if (/^cash(?: considerations?)?$/i.test(t)) return { kind: "cash" };
  const rights = t.match(/^(?:NBA\s+)?draft rights to\s+(.+)$/i);
  if (rights) {
    const [person] = people(rights[1], resolve) ?? [];
    return person ? { kind: "rights", person } : undefined;
  }
  const pick = t.match(
    /^(future\s+)?(unprotected\s+)?(?:(\d{4})\s+)?(?:(first|second)[- ]round\s+)?(?:draft\s+)?pick(\s+swap)?(?:\s+\(via\s+([^)]+)\))?$/i,
  );
  // A pick without its round is only ever a swap ("a 2030 pick swap").
  if (pick && (pick[4] || pick[5]))
    return {
      kind: "pick",
      future: Boolean(pick[1]) || undefined,
      unprotected: Boolean(pick[2]) || undefined,
      year: pick[3] ? Number(pick[3]) : undefined,
      round: pick[4] ? (pick[4].toLowerCase() === "first" ? 1 : 2) : undefined,
      swap: Boolean(pick[5]) || undefined,
      via: pick[6],
    };
  const counted = t.match(/^(two|three|four|five|six)\s+(first|second)[- ]round\s+(?:draft\s+)?picks$/i);
  if (counted)
    return {
      kind: "pick",
      count: NUMBERS[counted[1].toLowerCase()],
      round: counted[2].toLowerCase() === "first" ? 1 : 2,
    };
  const numbered = t.match(/^(\d+)(?:st|nd|rd|th) pick in the (\d{4}) NBA draft$/i);
  if (numbered) return { kind: "pick", number: Number(numbered[1]), year: Number(numbered[2]) };
  const [person, ...more] = people(t, resolve) ?? [];
  return person && !more.length ? { kind: "person", person } : undefined;
}

/** Assets, where a plural position ("Fs A and B") may span several. */
function assets(text: string, resolve: Resolvers): Asset[] | undefined {
  const out: Asset[] = [];
  let shared: string | undefined;
  for (const part of list(text)) {
    const m = part.match(POSITIONS);
    if (m) shared = m[2] ? m[1] : undefined;
    // "Fs A and B and draft considerations": the shared position covers people only.
    const one = (!m && shared ? asset(`${shared} ${part}`, resolve) : undefined) ?? asset(part, resolve);
    if (!one) return undefined;
    out.push(one);
  }
  return out.length ? out : undefined;
}

function contract(text: string): Contract | undefined {
  const m = text
    .trim()
    .toLowerCase()
    .match(/^(?:an?\s+)?(?:(one|two|three|four|five|six)-year\s+)?(maximum\s+)?(.+?)s?$/);
  if (!m) return undefined;
  const years = m[1] ? NUMBERS[m[1]] : undefined;
  const max = Boolean(m[2]) || undefined;
  const types: Record<string, Contract["type"]> = {
    contract: "standard",
    "two-way contract": "twoWay",
    "10-day contract": "tenDay",
    "rest-of-season contract": "restOfSeason",
    "rookie scale contract": "rookie",
    "rookie-scale contract": "rookie",
    "rookie contract": "rookie",
    extension: "extension",
    "contract extension": "extension",
    "veteran extension": "veteranExtension",
    "veteran contract extension": "veteranExtension",
    "rookie scale extension": "rookieExtension",
    "rookie-scale extension": "rookieExtension",
    "rookie contract extension": "rookieExtension",
    "rookie scale contract extension": "rookieExtension",
    "rookie-scale contract extension": "rookieExtension",
    "multiyear contract": "multiyear",
    "multi-year contract": "multiyear",
    "multiyear contract extension": "multiyearExtension",
    "multi-year contract extension": "multiyearExtension",
    "exhibit 10 contract": "exhibit10",
    "nba contract": "nba",
    "standard contract": "nba",
    "standard nba contract": "nba",
  };
  const type = types[m[3].replace(/contracts$/, "contract").replace(/extensions$/, "extension")];
  return type ? { type, years, max } : undefined;
}

function team(text: string, resolve: Resolvers): TeamRef {
  const name = text.trim().replace(/^the\s+/i, "");
  return { name, id: resolve.team(name) };
}

/** One sentence of a note, or undefined when it doesn't follow the usual grammar. */
export function parseSentence(text: string, resolve: Resolvers): Sentence | undefined {
  let m: RegExpMatchArray | null;
  if ((m = text.match(/^(Waived|Released)\s+(.+)$/)) || (m = text.match(/^(Placed)\s+(.+?)\s+on waivers$/))) {
    const list = people(m[2], resolve);
    return list && { verb: m[1] === "Released" ? "released" : "waived", people: list };
  }
  if ((m = text.match(/^Claimed\s+(.+?)\s+off waivers(?:\s+from\s+.+)?$/))) {
    const list = people(m[1], resolve);
    return list && { verb: "claimed", people: list };
  }
  if ((m = text.match(/^Signed head coach\s+(.+?)\s+to an?\s+(?:multiyear\s+)?(?:contract\s+)?extension$/i))) {
    return NAME.test(m[1]) ? { verb: "coachExtended", person: { name: m[1] } } : undefined;
  }
  if ((m = text.match(/^(Signed|Re-signed)\s+(.+)$/))) {
    const verb = m[1] === "Signed" ? "signed" : "reSigned";
    // "A to a 10-day contract and B to a two-way contract" is two deals.
    const several = (m[2].match(/\sto\s/g) ?? []).length > 1;
    const parts = several ? m[2].split(/\s+and\s+(?=(?:[A-Z][^,]*?\s+to\s+an?\s))/) : [m[2]];
    const deals = parts.map((part) => {
      const [who, terms] = part.split(/\s+to\s+(?=(?:an?\s+)?(?:[\w-]+\s)*(?:contracts?|extensions?)$)/i);
      const list = people(who, resolve);
      if (!list) return undefined;
      if (terms === undefined) return { people: list };
      const deal = contract(terms);
      return deal ? { people: list, contract: deal } : undefined;
    });
    return deals.every(Boolean) ? { verb, deals: deals as { people: Person[]; contract?: Contract }[] } : undefined;
  }
  if (
    (m = text.match(/^Converted (.+?)[’']s? contracts?\s+to\s+(.+)$/)) ||
    (m = text.match(/^Converted (?:the contract of\s+)?(.+?)\s+to\s+(.+)$/))
  ) {
    const list = people(m[1], resolve);
    const deal = contract(m[2]);
    return list && deal && { verb: "converted", people: list, contract: deal };
  }
  if ((m = text.match(/^(Assigned|Recalled)\s+(.+?)\s+(?:to|from)\s+the\s+G League$/))) {
    const list = people(m[2], resolve);
    return list && { verb: m[1] === "Assigned" ? "assigned" : "recalled", people: list };
  }
  if ((m = text.match(/^(Assigned|Recalled)\s+(.+?)\s+(?:to|from)\s+the\s+(.+?)\s+of the G League$/))) {
    const list = people(m[2], resolve);
    return list && { verb: m[1] === "Assigned" ? "assigned" : "recalled", people: list, club: m[3] };
  }
  if (
    (m = text.match(
      /^(?:Acquired|Received)\s+(.+?)(?:\s+from\s+(.+?))?(?:\s+(?:in exchange for|for)\s+(.+?))?(\s+as part of an?\s+[\w-]+\s+trade)?$/,
    ))
  ) {
    const get = assets(m[1], resolve);
    const give = m[3] ? assets(m[3], resolve) : undefined;
    if (!get || (m[3] && !give)) return undefined;
    const from = m[2]?.split(/\s+and\s+/);
    // "from Denver and Golden State" (several teams) stays in English.
    if (from && from.length > 1) return undefined;
    return {
      verb: "acquired",
      get,
      from: m[2] ? team(m[2], resolve) : undefined,
      give,
      multiTeam: Boolean(m[4]) || undefined,
    };
  }
  if ((m = text.match(/^Traded\s+(.+?)\s+to\s+(.+?)(?:\s+(?:in exchange for|for)\s+(.+))?$/))) {
    const give = assets(m[1], resolve);
    const get = m[3] ? assets(m[3], resolve) : undefined;
    if (!give || (m[3] && !get)) return undefined;
    return { verb: "traded", give, to: team(m[2], resolve), get };
  }
  if ((m = text.match(/^Exercised (?:its |the )?(third|fourth)-year (?:team )?options? on\s+(.+)$/i))) {
    const list = people(m[2], resolve);
    return list && { verb: "option", people: list, year: m[1].toLowerCase() === "third" ? 3 : 4 };
  }
  if ((m = text.match(/^(?:Hired|Named)\s+(.+?)\s+(?:as|to)?\s*head coach$/i))) {
    return NAME.test(m[1]) ? { verb: "hired", person: { name: m[1] }, role: "headCoach" } : undefined;
  }
  if ((m = text.match(/^Fired head coach\s+(.+)$/i))) {
    return NAME.test(m[1]) ? { verb: "fired", person: { name: m[1] }, role: "headCoach" } : undefined;
  }
  return undefined;
}

/**
 * NBA teams a note names as the other side of a trade ("from the L.A. Clippers"). ESPN files a trade under
 * one of its teams only, so these find it from the other.
 */
export function teamsIn(note: string, resolve: Resolvers): string[] {
  const ids = sentences(note).flatMap((text) => {
    const s = parseSentence(text, resolve);
    if (s?.verb === "acquired") return [s.from?.id];
    if (s?.verb === "traded") return [s.to.id];
    // Unparsed (three-team) trades still name their teams after "from" and "to".
    return [...text.matchAll(/\b(?:from|to) (?:the )?((?:[A-Z][\w.]*\s?){1,3})/g)].map((m) =>
      resolve.team(m[1].trim()),
    );
  });
  return [...new Set(ids.filter((id): id is string => Boolean(id)))];
}

/** What kind of move one sentence of a note is. */
export function kindOfSentence(sentence: string): Kind {
  if (/^(Signed|Re-signed|Converted|Claimed|Agreed|Exercised)/.test(sentence)) return "signing";
  if (/^(Waived|Released|Placed .* on waivers|Ended)/.test(sentence)) return "release";
  if (/^(Acquired|Received|Traded|Also acquired|Sent)/.test(sentence)) return "trade";
  if (/^(Assigned|Recalled)/.test(sentence)) return "gLeague";
  if (/^(Hired|Named|Fired|Promoted|Part ways|Announced)/.test(sentence)) return "staff";
  return "other";
}

/** Every kind of move in a note, in the order they come ("Signed A. Waived B." is a signing and a release). */
export function kindsOf(note: string): Kind[] {
  const kinds = sentences(note).map(kindOfSentence);
  // A trade's follow-up sentences ("Dallas received ... from Atlanta") are part of the trade.
  return [...new Set(kinds.includes("trade") ? kinds.filter((k) => k !== "other") : kinds)];
}

export const KINDS: Kind[] = ["signing", "release", "trade", "gLeague", "staff", "other"];

export function isKind(value: string): value is Kind {
  return (KINDS as string[]).includes(value);
}
