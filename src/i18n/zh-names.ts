/**
 * The site's Chinese names in AI-written Chinese text: a model writing Chinese often leaves a player or team in
 * English ("Stephen A. Smith 称 LeBron James 为...", "76ers 的阵容深度") while the rest of the page says 勒布朗·詹姆斯
 * and 76人. `withZhNames` puts the site's own names in: every player's and head coach's full English name, every
 * team's full name and nickname ("New York Knicks", "Knicks", "Sixers"), and, for the players an item is about,
 * their surname or first name alone when no one else in it shares it ("Towns" in a take about Karl-Anthony Towns).
 *
 * Only lines with Chinese in them are touched (a prep's English questions aren't), and in them never a URL, a
 * Markdown link's target, inline code or a quotation with no Chinese in it (an English quote stays as said).
 * Names are matched on whole words; a name the site has no Chinese for, or that names two people, stays in
 * English. Commentators and reporters have no Chinese names on the site, so they stay in English everywhere.
 *
 * Pure: the names come in as data (site-zh-names.ts for the app, offline-lexicon.ts for the takes job). Unit
 * tested in tests/unit/zh-names.test.ts.
 */

interface Target {
  zh: string;
  kind: "player" | "team" | "coach";
  id?: string;
}

/** A player or team by ESPN id, for glossaries and an item's own names. */
export interface NamePair {
  en: string;
  zh: string;
}

export interface ZhNames {
  /** Names of two or more words, by `nameKey` (case and accents folded). */
  multi: Map<string, Target>;
  /** One-word names ("Knicks", "76ers", "Sixers"), as written (accents folded, case kept). */
  single: Map<string, Target>;
  /** The most words a name has. */
  longest: number;
  players: Map<string, NamePair>;
  /** Teams by id: the full names ("New York Knicks", "纽约尼克斯") and nicknames ("Knicks", "尼克斯"). */
  teams: Map<string, NamePair & { enShort: string; zhShort: string }>;
}

export interface ZhNameData {
  /** Current players (`current`) win over former ones of the same name; among those, the more famous one. */
  players: { id: string; en: string; zh?: string; current: boolean; fame?: number }[];
  teams: {
    id: string;
    name: string;
    enShort: string;
    zh: string;
    zhShort: string;
    /** Other ways to write the full name ("L.A. Lakers"), in Chinese as the full name. */
    fullNames?: string[];
    /** Nicknames ("Sixers"), in Chinese as the short name. */
    aliases?: string[];
  }[];
  /** Former franchise names, "Seattle SuperSonics": "西雅图超音速". */
  formerTeams?: Record<string, string>;
  headCoaches?: { name: string; zh?: string }[];
}

/** What an item is about, by ESPN id: its players' surnames count alone in it. */
export interface NameContext {
  players?: readonly string[];
  teams?: readonly string[];
}

const SUFFIX = /^(jr|sr|ii|iii|iv|v)\.?$/i;
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * A name as looked up: accents, case and dots folded, and initials run together, so "J.J. Redick", "JJ Redick"
 * and "J. J. Redick" are one name, as are "Nikola Jokić" and "Nikola Jokic".
 */
export function nameKey(words: readonly string[]): string {
  const out: string[] = [];
  let initials = false;
  for (const w of words) {
    const p = fold(w).toLowerCase().replaceAll("’", "'").replaceAll(".", "");
    if (!p) continue;
    // Initials run together: "j b" -> "jb".
    if (p.length === 1 && initials) out[out.length - 1] += p;
    else out.push(p);
    initials = p.length === 1 || (initials && p.length === 1);
  }
  return out.join(" ");
}

const splitWords = (name: string) => name.trim().split(/\s+/).filter(Boolean);

/** The index of every name, built once (site-zh-names.ts memoizes it). */
export function buildZhNames(data: ZhNameData): ZhNames {
  type Candidate = Target & { rank: number };
  const multi = new Map<string, Candidate[]>();
  const single = new Map<string, Target>();
  const add = (en: string, target: Target, rank: number) => {
    const words = splitWords(en);
    if (words.length < 2) return;
    const key = nameKey(words);
    multi.set(key, [...(multi.get(key) ?? []), { ...target, rank }]);
  };

  const players = new Map<string, NamePair>();
  for (const p of data.players) {
    if (!p.zh || !p.en) continue;
    if (!players.has(p.id) || p.current) players.set(p.id, { en: p.en, zh: p.zh });
    // Current players and coaches first; among former players, the more famous.
    add(p.en, { zh: p.zh, kind: "player", id: p.id }, p.current ? 1e6 : (p.fame ?? 0));
  }
  for (const c of data.headCoaches ?? []) if (c.zh) add(c.name, { zh: c.zh, kind: "coach" }, 1e6);

  const teams: ZhNames["teams"] = new Map();
  for (const t of data.teams) {
    teams.set(t.id, { en: t.name, zh: t.zh, enShort: t.enShort, zhShort: t.zhShort });
    const full = { zh: t.zh, kind: "team" as const, id: t.id };
    const short = { zh: t.zhShort, kind: "team" as const, id: t.id };
    for (const name of [t.name, ...(t.fullNames ?? [])]) add(name, full, 2e6);
    for (const alias of [t.enShort, ...(t.aliases ?? [])]) {
      if (splitWords(alias).length === 1) single.set(fold(alias), short);
      else add(alias, short, 1.9e6);
    }
  }
  for (const [en, zh] of Object.entries(data.formerTeams ?? {}))
    if (!/[()]/.test(en)) add(en, { zh, kind: "team" }, 1.5e6);

  // The best candidate of each name, unless two different Chinese names tie for it (two people, one name).
  const chosen = new Map<string, Target>();
  for (const [key, list] of multi) {
    const best = Math.max(...list.map((c) => c.rank));
    const top = list.filter((c) => c.rank === best);
    if (new Set(top.map((c) => c.zh)).size > 1) continue;
    const { zh, kind, id } = top[0];
    chosen.set(key, { zh, kind, ...(id && { id }) });
  }
  // "Jaren Jackson Jr." is "Jaren Jackson" too, unless that is someone else ("Gary Payton II", "Gary Payton").
  for (const p of data.players) {
    const words = splitWords(p.en ?? "");
    if (!p.zh || words.length < 3 || !SUFFIX.test(words.at(-1)!)) continue;
    const bare = nameKey(words.slice(0, -1));
    const target = chosen.get(nameKey(words));
    if (target && !multi.has(bare)) chosen.set(bare, target);
  }
  let longest = 1;
  for (const key of chosen.keys()) longest = Math.max(longest, key.split(" ").length + 2);
  return { multi: chosen, single, longest, players, teams };
}

const HAN = /[\u3400-\u9fff]/;
/** Chinese characters and punctuation, full-width forms and curly quotes: no space is needed next to them. */
const CJK_SIDE = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef\u2018-\u201d]/;
/** A word in Latin letters or digits, with the dots, apostrophes and hyphens names have. */
const TOKEN = /[\p{Script=Latin}\p{N}][\p{Script=Latin}\p{N}\p{M}.'’-]*/gu;
/**
 * What is never touched: URLs, Markdown link targets, inline code, quotations without Chinese in them, and English
 * in brackets, the original of a name just given in Chinese ("勒布朗·詹姆斯（LeBron James）").
 */
const PROTECTED =
  /https?:\/\/[^\s<>()（）[\]]+|www\.[^\s<>()（）[\]]+|\]\([^)\s]*\)|`[^`\n]*`|“[^“”\n]*”|"[^"\n]*"|「[^」\n]*」|『[^』\n]*』|‘[^‘’\n]*’|（[^（）\n]*）|\([^()\n]*\)/g;

function protectedRanges(line: string): [number, number][] {
  const out: [number, number][] = [];
  for (const m of line.matchAll(PROTECTED)) {
    const quote = /^[“"「『‘（(]/.test(m[0]);
    // A quotation (or an aside) in Chinese is the text's own words: its names are replaced like any other.
    if (quote && HAN.test(m[0])) continue;
    out.push([m.index, m.index + m[0].length]);
  }
  return out;
}

/** The surnames and first names of the item's players that no one else in it shares: "Towns" -> 唐斯. */
function contextNames(names: ZhNames, context: NameContext): Map<string, string> {
  const found = new Map<string, string[]>();
  for (const id of new Set(context.players ?? [])) {
    const p = names.players.get(id);
    if (!p) continue;
    const en = splitWords(p.en).filter((w) => !SUFFIX.test(w));
    const zh = p.zh.split("·");
    if (en.length < 2 || zh.length < 2) continue;
    const pairs: [string, string][] = [
      [en.at(-1)!, zh.at(-1)!],
      [en[0], zh[0]],
    ];
    for (const [word, zhWord] of pairs) {
      if (word.length < 3 || /\./.test(word) || zhWord.length < 2) continue;
      const key = fold(word);
      found.set(key, [...(found.get(key) ?? []), zhWord]);
    }
  }
  const out = new Map<string, string>();
  for (const [word, zh] of found) if (new Set(zh).size === 1 && zh.length === 1) out.set(word, zh[0]);
  return out;
}

interface Token {
  text: string;
  start: number;
  end: number;
}

/**
 * Whether token `i` stands alone, not next to another capitalized word: "Curry" in "Curry 和" is Stephen Curry in
 * a take about him, in "Dell Curry" it isn't; nor is "Stephen" in "Stephen A. Smith".
 */
function alone(line: string, tokens: Token[], i: number): boolean {
  const near = (j: number) =>
    tokens[j] &&
    /^[A-Z]/.test(tokens[j].text) &&
    /^[ \u00a0]+$/.test(line.slice(Math.min(tokens[i].end, tokens[j].end), Math.max(tokens[i].start, tokens[j].start)));
  return !near(i - 1) && !near(i + 1);
}

/** A name starting at token `i`: how many tokens, its Chinese, and where it ends in the line. */
function nameAt(
  line: string,
  tokens: Token[],
  i: number,
  names: ZhNames,
  own: Map<string, string>,
): { n: number; zh: string; end: number; possessive: boolean } | undefined {
  // A run of words with only spaces between them.
  let run = 1;
  while (
    i + run < tokens.length &&
    run < names.longest &&
    /^[ \u00a0]+$/.test(line.slice(tokens[i + run - 1].end, tokens[i + run].start))
  )
    run++;
  for (let n = run; n >= 1; n--) {
    const words = tokens.slice(i, i + n).map((t) => t.text);
    const last = words[n - 1];
    let end = tokens[i + n - 1].end;
    let possessive = false;
    let word = last;
    if (/['’]s$/i.test(word)) {
      word = word.slice(0, -2);
      possessive = true;
    }
    // A dot after the name ends the sentence, unless the name ends in one ("Jr.", an initial).
    const dotted = word.endsWith(".");
    const variants = dotted ? [word, word.replace(/\.+$/, "")] : [word];
    for (const v of variants) {
      if (!v) continue;
      const all = [...words.slice(0, -1), v];
      const zh =
        n === 1
          ? (names.single.get(fold(v).replace(/’/g, "'"))?.zh ??
            (alone(line, tokens, i) ? own.get(fold(v)) : undefined))
          : names.multi.get(nameKey(all))?.zh;
      if (!zh) continue;
      if (!possessive && v !== word) end -= word.length - v.length;
      return { n, zh, end, possessive };
    }
  }
  return undefined;
}

function replaceLine(line: string, names: ZhNames, own: Map<string, string>): string {
  const guarded = protectedRanges(line);
  const inGuard = (at: number) => guarded.some(([a, b]) => at >= a && at < b);
  const tokens: Token[] = [...line.matchAll(TOKEN)].map((m) => ({
    // A word's trailing hyphens or apostrophes aren't part of it ("Towns'" is Towns and an apostrophe).
    text: m[0].replace(/[-'’]+$/, ""),
    start: m.index,
    end: m.index + m[0].replace(/[-'’]+$/, "").length,
  }));

  let out = "";
  let at = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const before = line[t.start - 1];
    // Hashtags, handles and words glued to others ("@Knicks", "#Knicks", "x76ers") are left alone.
    // Chinese right before it is no glue: models often write "称LeBron James为" without spaces.
    if (inGuard(t.start) || (before && !HAN.test(before) && /[#@\p{L}\p{N}_/]/u.test(before))) continue;
    const found = nameAt(line, tokens, i, names, own);
    if (!found) continue;
    let { end, possessive } = found;
    // "Towns'": the possessive of a name ending in s.
    if (
      !possessive &&
      /['’]/.test(line[end] ?? "") &&
      /s$/i.test(line.slice(0, end)) &&
      !/[\p{L}\p{N}]/u.test(line[end + 1] ?? "")
    ) {
      end++;
      possessive = true;
    }
    const after = line[end] ?? "";
    if (!HAN.test(after) && /[\p{L}\p{N}]/u.test(after)) continue;
    // No space between the Chinese name and Chinese around it: "称 LeBron James 为" -> "称勒布朗·詹姆斯为".
    let head = out + line.slice(at, t.start);
    const trimmed = head.replace(/[ \u00a0]+$/, "");
    if (CJK_SIDE.test(trimmed.at(-1) ?? "")) head = trimmed;
    const spaces = /^[ \u00a0]*/.exec(line.slice(end))![0];
    const next = line[end + spaces.length] ?? "";
    out = head + found.zh + (possessive && next !== "的" ? "的" : "");
    at = CJK_SIDE.test(next) ? end + spaces.length : end;
    i += found.n - 1;
  }
  return out + line.slice(at);
}

/**
 * `text` with the site's Chinese names for the English ones left in it (see the top of this file). Lines without
 * Chinese come back as they are; so does text that is all Chinese already.
 */
export function withZhNames(text: string, names: ZhNames, context: NameContext = {}): string {
  if (!text || !/[A-Za-z0-9]/.test(text) || !HAN.test(text)) return text;
  const own = contextNames(names, context);
  return text.replace(/[^\n]+/g, (line) =>
    HAN.test(line) && /[A-Za-z0-9]/.test(line) ? replaceLine(line, names, own) : line,
  );
}

/** The players' and teams' names for a model's glossary, in English and the site's Chinese. */
export function glossaryOf(names: ZhNames, ids: NameContext): (NamePair & { enShort?: string; zhShort?: string })[] {
  return [
    ...[...new Set(ids.players ?? [])].flatMap((id) => names.players.get(id) ?? []),
    ...[...new Set(ids.teams ?? [])].flatMap((id) => names.teams.get(id) ?? []),
  ];
}

/** Other ways headlines and models write teams' full names. */
const FULL_NAMES: Record<string, string[]> = {
  "12": ["Los Angeles Clippers", "L.A. Clippers"],
  "13": ["L.A. Lakers", "LA Lakers"],
};
/** Nicknames headlines and models use for teams, beyond data/nicknames.json's. */
const NICKNAMES: Record<string, string[]> = {
  "3": ["Pels"],
  "16": ["Wolves", "T-Wolves"],
  "22": ["Blazers"],
};

/** The data files the names come from, as read (the app imports them; the takes job reads them from disk). */
export interface ZhNameFiles {
  /** data/players-zh.json's players: everyone on a roster at the last sync. */
  rostered: Record<string, { en?: string; zh: string }>;
  /** data/players-all-time.json's players. */
  allTime: readonly { id: string; en: string; zh?: string; fame: number }[];
  /** data/teams.json. */
  teams: Record<string, { enShort: string; zh: string; zhShort: string }>;
  /** data/team-coaches.json's teams: the team's full name and head coach. */
  coaches: Record<string, { team?: string; headCoach?: { name: string; zh?: string } }>;
  /** data/nicknames.json's teams. */
  nicknames: Record<string, { name?: string; en?: string[] }>;
  /** data/historical-teams-zh.json's teams. */
  formerTeams: Record<string, string>;
}

export function zhNameData(files: ZhNameFiles): ZhNameData {
  return {
    players: [
      ...Object.entries(files.rostered).flatMap(([id, p]) => (p.en ? [{ id, en: p.en, zh: p.zh, current: true }] : [])),
      ...files.allTime.map((p) => ({ id: p.id, en: p.en, zh: p.zh, current: false, fame: p.fame })),
    ],
    teams: Object.entries(files.teams).flatMap(([id, t]) => {
      const name = files.coaches[id]?.team ?? files.nicknames[id]?.name;
      if (!name) return [];
      // "C's", "Showtime (1980s)": not names a model writes in a sentence.
      const nicknames = (files.nicknames[id]?.en ?? []).filter((n) => /^[\p{L}\p{N} .-]+$/u.test(n));
      return [
        {
          id,
          name,
          enShort: t.enShort,
          zh: t.zh,
          zhShort: t.zhShort,
          fullNames: FULL_NAMES[id],
          aliases: [...nicknames, ...(NICKNAMES[id] ?? [])],
        },
      ];
    }),
    formerTeams: files.formerTeams,
    headCoaches: Object.values(files.coaches).flatMap((c) => (c.headCoach ? [c.headCoach] : [])),
  };
}
