/**
 * Reads ESPN's one-line transaction notes ("Signed G Blake Wesley to a 10-day contract. Waived F Jay Huff")
 * into structured sentences, so they can be shown in Chinese with Chinese names and linked to player and
 * team pages. ESPN writes them by hand, so anything outside the usual grammar is left as it is (`undefined`)
 * and shown in English. Pure, unit tested in tests/unit/transactions.test.ts against a year of real notes.
 */

export type Kind = "signing" | "release" | "trade" | "gLeague" | "injury" | "suspension" | "staff" | "other";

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
  | { verb: "option"; people: Person[]; year?: 3 | 4 }
  | { verb: "coachExtended"; person: Person }
  | { verb: "acquired"; get: Asset[]; from?: TeamRef; give?: Asset[]; multiTeam?: boolean }
  | { verb: "traded"; give: Asset[]; to: TeamRef; get?: Asset[] }
  | { verb: "injured" | "activated" | "retired" | "qualifyingOffer"; people: Person[] }
  /** An offer sheet another team gave a restricted free agent: matched (he stays) or not (he leaves). */
  | { verb: "offerSheet"; matched: boolean; people: Person[]; by?: TeamRef }
  | { verb: "suspended"; people: Person[]; games?: number; withoutPay?: boolean }
  /** Another team's side of a trade: "Dallas received draft considerations from Atlanta". */
  | { verb: "received"; team: TeamRef; assets: Asset[]; from?: TeamRef }
  | {
      verb: "multiTrade";
      /** What the team gets, and from whom. */
      get: { assets: Asset[]; from?: TeamRef }[];
      /** What it sends where, when the note says. */
      sent: { assets: Asset[]; to: TeamRef }[];
      /** Teams in the trade: 3 for "a three-team trade". */
      parties?: number;
    }
  | { verb: "staff"; action: "named" | "promoted" | "fired" | "resigned" | "extended"; people: Person[]; role: Role };

/** Front-office and coaching jobs the notes name, by their English title. */
export const ROLES = {
  "head coach": "主教练",
  coach: "主教练",
  "interim head coach": "临时主教练",
  "interim coach": "临时主教练",
  "associate head coach": "首席助理教练",
  "lead assistant coach": "首席助理教练",
  "assistant coach": "助理教练",
  "player development coach": "球员发展教练",
  "player development assistant": "球员发展助理",
  "director of player development": "球员发展总监",
  "shooting coach": "投篮教练",
  "strength and conditioning coach": "体能教练",
  "head strength and conditioning coach": "首席体能教练",
  "athletic trainer": "防护师",
  "head athletic trainer": "首席防护师",
  "video coordinator": "视频协调员",
  "general manager": "总经理",
  "assistant general manager": "助理总经理",
  "vice president of basketball operations": "篮球运营副总裁",
  "senior vice president of basketball operations": "篮球运营高级副总裁",
  "executive vice president of basketball operations": "篮球运营执行副总裁",
  "president of basketball operations": "篮球运营总裁",
  president: "总裁",
  "team president": "球队总裁",
  "director of player personnel": "球员人事总监",
  "director of pro personnel": "职业球员人事总监",
  "director of scouting": "球探总监",
  "director of basketball operations": "篮球运营总监",
  scout: "球探",
  "advance scout": "先期球探",
  "special assistant": "特别助理",
  "senior advisor": "高级顾问",
  consultant: "顾问",
  "chief executive officer": "首席执行官",
  ceo: "首席执行官",
} as const;
export type Role = keyof typeof ROLES;

/** The job titles, longest first, as one regex alternation; plurals ("assistant coaches") too. */
const ROLE = Object.keys(ROLES)
  .sort((a, b) => b.length - a.length)
  .map((r) => r.replace(/ /g, "\\s+"))
  .join("|");
const roleOf = (text: string): Role | undefined => {
  const key = text
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/(coach|manager|scout|assistant|advisor|consultant|trainer|coordinator|president)(?:e?s)$/, "$1");
  return key in ROLES ? (key as Role) : undefined;
};

export interface Resolvers {
  /** ESPN id of a player by English name, when known; `year` lets it match a misspelled name. */
  player: (name: string, year?: number) => string | undefined;
  /** The year of the note being read. */
  year?: number;
  /** ESPN id of an NBA team by how a note names it ("Cleveland", "the L.A. Clippers"), in `year`. */
  team: (name: string, year?: number) => string | undefined;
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
  [/^Place\b/, "Placed"],
  // "..., who had been with the Miami Heat," / "who had been waived by ...": where they came from, left out.
  [/,?\s+who (?:had been|was|were) (?:with|waived by|released by|playing (?:for|in)) [^,]+,?/g, ""],
  [/\s+(?:for|through) the (?:remainder|rest) of the(?: \d{4}-\d{2})? season$/, " to a rest-of-season contract"],
  [/\s+through the (?:\d{4}(?:-\d{2})?) season$/, ""],
  [/^((?:Signed|Re-signed) .+?) from (?:the )?[\w .'-]+ \((?:NBADL|NBAGL|D-League)\)/, "$1"],
  [/^Transferred (.+) from /, "Recalled $1 from "],
  [/^Transferred (.+) to /, "Assigned $1 to "],
  [/\bswing ?m[ae]n\b/gi, "guard-forward"],
  [/\badn\b/g, "and"],
  [/^Reassigned\b/, "Assigned"],
  [/\bDevelopement\b/g, "Development"],
  // "G A, their first-round pick, and ...": the pick he was, left out.
  [
    /,\s+(?:their|a|the team's)\s+(?:\d{4}\s+)?(?:first|second)-round (?:draft )?picks?(?: in the \d{4} draft)?(?=,|\s+(?:to|and)\s|$)/g,
    "",
  ],
  [/,\s+(?:first|second)-round (?:draft )?picks in the \d{4} draft,/g, ""],
  [/,\s+the \d+(?:st|nd|rd|th) (?:overall )?pick (?:in|of) the \d{4} (?:NBA )?draft,/gi, ""],
  [/\s+with (?:club|team) options?$/, ""],
  [/\bijured\b/g, "injured"],
  [/\b(?:the )?rights to\b/gi, "draft rights to"],
  [/\bdraft draft rights to\b/gi, "draft rights to"],
  // "Signed free agent G A", "Traded 2010 second-round pick B": the description says nothing a name doesn't.
  [/\b(?:unrestricted |restricted )?free agents? (?=\p{Lu})/gu, ""],
  [/\b(?:undrafted )?rookies? (?=\p{Lu})/gu, ""],
  [/\b(?:\d{4} )?(?:first|second)-round (?:draft )?picks? (?=\p{Lu}\p{Ll})/gu, ""],
];

/** Positions written out ("Signed forwards A and B", "guard-forward C"), as ESPN's letters. */
const WORD_POSITIONS: Record<string, string> = {
  "point guard": "PG",
  "shooting guard": "SG",
  "small forward": "SF",
  "power forward": "PF",
  "guard-forward": "G-F",
  "forward-guard": "F-G",
  "forward-center": "F-C",
  "center-forward": "C-F",
  "guard/forward": "G/F",
  "forward/center": "F/C",
  guard: "G",
  forward: "F",
  center: "C",
};
const WORD_POSITION = new RegExp(`\\b(${Object.keys(WORD_POSITIONS).join("|")})(s?)\\s+(?=\\p{Lu})`, "giu");

/** One sentence in the shape the parser reads: spaces, typos, positions and descriptions tidied. */
function tidy(sentence: string): string {
  const letters = (t: string) =>
    t.replace(WORD_POSITION, (_, word: string, plural: string) => `${WORD_POSITIONS[word.toLowerCase()]}${plural} `);
  // Positions first, so "free agent guard A" is "free agent G A" for the fixes; again after, for
  // "swingman", which the fixes write out.
  return letters(FIXES.reduce((t, [from, to]) => t.replace(from, to), letters(sentence.replace(/\s+/g, " ").trim())));
}

/**
 * The sentences of a note: "A. B" is two, and so is "A; b" (older notes); "Jr. Smith" and "L.A." are not
 * sentence ends.
 */
export function sentences(note: string): string[] {
  return (
    note
      .trim()
      // "Dallas received A from Atlanta, while Oklahoma City received B": two sentences, each a team's side.
      .split(/(?<=[a-z0-9)])\.\s+(?=[A-Z])|;\s+|,\s+while\s+(?=[A-Z][\w.' ]+ received )/)
      .map((s) => s.trim().replace(/\.$/, ""))
      .filter(Boolean)
      .map((s) => tidy(s[0].toUpperCase() + s.slice(1)))
  );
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
    out.push({ name, position, id: resolve.player(name, resolve.year) });
  }
  return out.length ? out : undefined;
}

/** Staff named in a note: names only (coaches and executives have no ESPN player page). */
function staff(text: string): Person[] | undefined {
  const names = list(text);
  return names.length && names.every((n) => NAME.test(n)) ? names.map((name) => ({ name })) : undefined;
}

function asset(text: string, resolve: Resolvers): Asset | undefined {
  const t = text.trim().replace(/^(?:a|an|the)\s+/i, "");
  if (/^(?:future\s+)?(?:draft\s+)?considerations?$/i.test(t))
    return { kind: "considerations", future: /^future/i.test(t) || undefined };
  if (/^cash(?: considerations?)?$/i.test(t)) return { kind: "cash" };
  const rights = t.match(/^(?:NBA\s+)?(?:draft\s+)?rights? to\s+(.+)$/i);
  if (rights) {
    const [person] = people(rights[1], resolve) ?? [];
    return person ? { kind: "rights", person } : undefined;
  }
  const pick = t.match(
    /^(future\s+)?(unprotected\s+)?(?:conditional\s+)?(?:(\d{4})\s+)?(?:(first|second)[- ]round\s+)?(?:draft\s+)?pick(\s+swap)?(?:\s+\(via\s+([^)]+)\))?$/i,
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
  const inDraft = t.match(
    /^(future\s+)?(?:conditional\s+)?(first|second)[- ]round\s+(?:draft\s+)?pick\s+in\s+(?:the\s+)?(\d{4})(?:\s+NBA)?\s+draft$/i,
  );
  if (inDraft)
    return {
      kind: "pick",
      future: Boolean(inDraft[1]) || undefined,
      round: inDraft[2].toLowerCase() === "first" ? 1 : 2,
      year: Number(inDraft[3]),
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

/**
 * "A from Dallas and B and C from Oklahoma City" (or "... to ..."): assets by the team they come from or go
 * to. A team name ends where a known NBA team does, since names and lists both use "and".
 */
function legs(
  text: string,
  word: "from" | "to",
  resolve: Resolvers,
): { assets: Asset[]; team?: TeamRef }[] | undefined {
  const parts = text.split(new RegExp(`\\s+${word}\\s+`));
  const out: { assets: Asset[]; team?: TeamRef }[] = [];
  let pending = parts[0];
  for (const part of parts.slice(1)) {
    const words = part.split(" ");
    // The shortest run of words that is a team, followed by the end or by the next assets.
    let cut = 0;
    for (let n = 1; n <= Math.min(4, words.length); n++) {
      const name = words.slice(0, n).join(" ").replace(/,$/, "");
      const rest = words.slice(n).join(" ");
      if (resolve.team(name.replace(/^the\s+/i, ""), resolve.year) && (!rest || /^(?:and\s|,\s*)/.test(rest))) {
        cut = n;
        break;
      }
    }
    if (!cut) return undefined;
    const got = assets(pending, resolve);
    if (!got) return undefined;
    out.push({ assets: got, team: team(words.slice(0, cut).join(" ").replace(/,$/, ""), resolve) });
    pending = words
      .slice(cut)
      .join(" ")
      .replace(/^(?:and\s+|,\s*(?:and\s+)?)/, "");
  }
  // Whatever is left after the last team came with no team named: part of the same deal, from the last one.
  if (pending.trim()) {
    const rest = assets(pending, resolve);
    if (!rest || !out.length) return undefined;
    out[out.length - 1].assets.push(...rest);
  }
  return out.length ? out : undefined;
}

function team(text: string, resolve: Resolvers): TeamRef {
  const name = text.trim().replace(/^the\s+/i, "");
  return { name, id: resolve.team(name, resolve.year) };
}

/** One sentence of a note, or undefined when it doesn't follow the usual grammar. */
export function parseSentence(text: string, resolve: Resolvers): Sentence | undefined {
  let m: RegExpMatchArray | null;
  if ((m = text.match(/^Requested waivers on\s+(.+)$/))) {
    const list = people(m[1], resolve);
    return list && { verb: "waived", people: list };
  }
  if (
    (m = text.match(
      /^Placed\s+(.+?)\s+on (?:the )?injured (?:list|reserve)(?:\s+(?:with|due to|because of|retroactive)\b.*)?$/,
    ))
  ) {
    const list = people(m[1], resolve);
    return list && { verb: "injured", people: list };
  }
  if ((m = text.match(/^Activated\s+(.+?)(?:\s+(?:from|off) (?:the )?injured (?:list|reserve))?$/))) {
    const list = people(m[1], resolve);
    return list && { verb: "activated", people: list };
  }
  if (
    (m = text.match(
      /^Suspended\s+(.+?)\s+(one|two|three|four|five|six|\d+)\s+games?(\s+without pay)?(?:[\s,]+(?:for|after)\b.*)?$/,
    ))
  ) {
    const list = people(m[1], resolve);
    const games = NUMBERS[m[2]] ?? Number(m[2]);
    return list && { verb: "suspended", people: list, games, withoutPay: Boolean(m[3]) || undefined };
  }
  if (
    (m = text.match(
      /^(Matched|Did not match|Declined to match) the (?:[\w-]+ )?offer sheet (?:given|tendered|signed|extended) (?:to|by) (.+?)(?: (?:by|with|from) (?:the )?(.+?))?$/,
    ))
  ) {
    const list = people(m[2], resolve);
    return (
      list && {
        verb: "offerSheet",
        matched: m[1] === "Matched",
        people: list,
        by: m[3] ? team(m[3], resolve) : undefined,
      }
    );
  }
  if ((m = text.match(/^Announced the retirement of\s+(.+)$/))) {
    const list = people(m[1], resolve);
    return list && { verb: "retired", people: list };
  }
  if ((m = text.match(/^(?:Made|Extended) (?:a )?qualifying offers? to\s+(.+)$/))) {
    const list = people(m[1], resolve);
    return list && { verb: "qualifyingOffer", people: list };
  }
  if ((m = text.match(/^Agreed to terms with\s+(.+?)(?:\s+on\s+(an?\s+.+))?$/))) {
    const list = people(m[1], resolve);
    const deal = m[2] ? contract(m[2]) : undefined;
    if (!list || (m[2] && !deal)) return undefined;
    return { verb: "signed", deals: [{ people: list, contract: deal }] };
  }
  if (
    (m = text.match(
      new RegExp(`^Announced the resignation of\\s+((?:${ROLE})(?:\\s+and\\s+(?:${ROLE}))?)\\s+(.+)$`, "i"),
    ))
  ) {
    const role = roleOf(m[1].split(/\s+and\s+/).pop()!);
    const list = staff(m[2]);
    return role && list && { verb: "staff", action: "resigned", people: list, role };
  }
  if (
    (m = text.match(
      new RegExp(`^Signed\\s+((?:${ROLE}))\\s+(.+?)\\s+to an?\\s+(?:[\\w-]+\\s+)*?(?:contract\\s+)?extensions?$`, "i"),
    )) ||
    (m = text.match(new RegExp(`^Extended the contracts? of\\s+((?:${ROLE})(?:e?s)?)\\s+(.+)$`, "i")))
  ) {
    const role = roleOf(m[1]);
    const list = staff(m[2]);
    return role && list && { verb: "staff", action: "extended", people: list, role };
  }
  // "Promoted assistant coach Tyrone Corbin to head coach", "Named assistant coach Frank Vogel interim coach".
  if (
    (m = text.match(new RegExp(`^(Named|Promoted)\\s+(?:${ROLE})\\s+(.+?)\\s+(?:to\\s+|as\\s+)?((?:${ROLE}))$`, "i")))
  ) {
    const role = roleOf(m[3]);
    const list = staff(m[2]);
    return role && list && { verb: "staff", action: m[1] === "Promoted" ? "promoted" : "named", people: list, role };
  }
  if (
    (m = text.match(
      new RegExp(`^(Named|Hired|Promoted)\\s+(.+?)\\s+(?:as\\s+|to\\s+)?(?:the\\s+)?((?:${ROLE})(?:e?s)?)$`, "i"),
    ))
  ) {
    const role = roleOf(m[3]);
    const list = staff(m[2]);
    if (!role || !list) return undefined;
    return { verb: "staff", action: m[1] === "Promoted" ? "promoted" : "named", people: list, role };
  }
  if ((m = text.match(new RegExp(`^Fired\\s+((?:head\\s+)?(?:${ROLE}))\\s+(.+)$`, "i")))) {
    const role = roleOf(m[1]);
    const list = staff(m[2]);
    return role && list && { verb: "staff", action: "fired", people: list, role };
  }
  if ((m = text.match(new RegExp(`^Fired\\s+(.+?)\\s+as\\s+((?:${ROLE}))$`, "i")))) {
    const role = roleOf(m[2]);
    const list = staff(m[1]);
    return role && list && { verb: "staff", action: "fired", people: list, role };
  }
  if ((m = text.match(/^(Waived|Released)\s+(.+)$/)) || (m = text.match(/^(Placed)\s+(.+?)\s+on waivers$/))) {
    const list = people(m[2], resolve);
    return list && { verb: m[1] === "Released" ? "released" : "waived", people: list };
  }
  if ((m = text.match(/^Claimed\s+(.+?)\s+off waivers(?:\s+from\s+.+)?$/))) {
    const list = people(m[1], resolve);
    return list && { verb: "claimed", people: list };
  }
  if ((m = text.match(/^Signed (?:head )?coach\s+(.+?)\s+to an?\s+(?:[\w-]+\s+)*?(?:contract\s+)?extension$/i))) {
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
  if (
    (m = text.match(
      /^(Assigned|Recalled)\s+(.+?)\s+(?:to|from)\s+(?:the\s+)?(.+?)\s+\((?:NBADL|NBAGL|D-League|NBA D-League|NBA G League|G League)\)$/,
    ))
  ) {
    const list = people(m[2], resolve);
    return list && { verb: m[1] === "Assigned" ? "assigned" : "recalled", people: list, club: m[3] };
  }
  if (
    (m = text.match(
      /^(Assigned|Recalled)\s+(.+?)\s+(?:to|from)\s+the\s+(?:G League|NBA Development League|D-League|NBDL)$/,
    ))
  ) {
    const list = people(m[2], resolve);
    return list && { verb: m[1] === "Assigned" ? "assigned" : "recalled", people: list };
  }
  if (
    (m = text.match(
      /^(Assigned|Recalled)\s+(.+?)\s+(?:to|from)\s+(?:the\s+)?(.+?)\s+of the (?:G League|NBA Development League|NBA D-League|D-League|NBDL)$/,
    ))
  ) {
    const list = people(m[2], resolve);
    return list && { verb: m[1] === "Assigned" ? "assigned" : "recalled", people: list, club: m[3] };
  }
  if ((m = text.match(/^((?:[A-Z][\w.']*\s){0,3}[A-Z][\w.']*) received\s+(.+?)(?:\s+from\s+(.+?))?$/))) {
    const who = team(m[1], resolve);
    // "from Atlanta and Dallas": the first is enough to tie it to the trade, whose teams are all listed.
    const fromText = m[3]?.split(/\s+and\s+/)[0];
    const got = assets(m[2], resolve);
    if (!who.id || !got) return undefined;
    return { verb: "received", team: who, assets: got, from: fromText ? team(fromText, resolve) : undefined };
  }
  if (
    (m = text.match(
      /^(?:Acquired|Received)\s+(.+?)\s+(?:in|as part of)\s+an?\s+(three|four|five)[- ]team\s+(?:trade|deal)(?:\s+(?:that|which)\s+(?:also\s+)?sent\s+(.+))?$/,
    ))
  ) {
    const [gets, sentToo] = m[1].split(/\s+and\s+sent\s+/);
    const get = legs(gets, "from", resolve);
    const sentText = [sentToo, m[3]].filter(Boolean).join(" and ");
    const sent = sentText ? legs(sentText, "to", resolve) : [];
    if (!get || !sent || sent.some((l) => !l.team)) return undefined;
    return {
      verb: "multiTrade",
      get: get.map((l) => ({ assets: l.assets, from: l.team })),
      sent: sent.map((l) => ({ assets: l.assets, to: l.team! })),
      parties: NUMBERS[m[2]],
    };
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
  if (
    (m = text.match(
      /^(?:Exercised|Picked up) (?:its |their |the )?(?:(third|fourth)-year )?(?:team |contract )?options? (?:for the [\d-]+ season )?(?:on|of|for) (?:the contract of )?(.+?)(?: (?:for|through) the [\d-]+ season)?$/i,
    ))
  ) {
    const list = people(m[2], resolve);
    const year = m[1] ? (m[1].toLowerCase() === "third" ? 3 : 4) : undefined;
    return list && { verb: "option", people: list, year };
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
    if (s?.verb === "received") return [s.team.id, s.from?.id];
    if (s?.verb === "multiTrade") return [...s.get.map((l) => l.from?.id), ...s.sent.map((l) => l.to.id)];
    // Unparsed (three-team) trades still name their teams after "from" and "to".
    return [...text.matchAll(/\b(?:from|to) (?:the )?((?:[A-Z][\w.]*\s?){1,3})/g)].map((m) =>
      resolve.team(m[1].trim(), resolve.year),
    );
  });
  return [...new Set(ids.filter((id): id is string => Boolean(id)))];
}

/** What kind of move one sentence of a note is. */
export function kindOfSentence(sentence: string): Kind {
  if (/^(Placed .* injured|Activated)/.test(sentence)) return "injury";
  if (/^Suspended/.test(sentence)) return "suspension";
  if (/^Signed (?:head )?coach/.test(sentence)) return "staff";
  if (/^(Signed|Re-signed|Converted|Claimed|Agreed|Exercised|Made .*qualifying|Extended .*qualifying)/.test(sentence))
    return "signing";
  if (/^(Waived|Released|Placed .* on waivers|Requested waivers|Ended)/.test(sentence)) return "release";
  if (/^(Acquired|Received|Traded|Also acquired|Sent)/.test(sentence) || / received /.test(sentence)) return "trade";
  if (/^(Assigned|Recalled)/.test(sentence)) return "gLeague";
  if (/^Announced the retirement/.test(sentence)) return "other";
  if (/^(Matched|Did not match|Declined to match) the/.test(sentence)) return "signing";
  if (/^(Hired|Named|Fired|Promoted|Part ways|Parted ways|Announced|Relieved)/.test(sentence)) return "staff";
  return "other";
}

/** Every kind of move in a note, in the order they come ("Signed A. Waived B." is a signing and a release). */
export function kindsOf(note: string): Kind[] {
  const kinds = sentences(note).map(kindOfSentence);
  // A trade's follow-up sentences ("Dallas received ... from Atlanta") are part of the trade.
  return [...new Set(kinds.includes("trade") ? kinds.filter((k) => k !== "other") : kinds)];
}

export const KINDS: Kind[] = ["signing", "release", "trade", "gLeague", "injury", "suspension", "staff", "other"];

export function isKind(value: string): value is Kind {
  return (KINDS as string[]).includes(value);
}
