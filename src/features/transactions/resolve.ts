/**
 * Looking up the players and teams a transaction note names. Pure builders over plain lists, so the app
 * and the tests share them. Unit tested in tests/unit/transactions.test.ts.
 */
import { normalizeName } from "@/i18n/names";

/**
 * Names without "Jr."/"III" and with initials joined, so "Kevin Porter Jr." meets "Kevin Porter" and
 * "A.J. Johnson" meets "AJ Johnson".
 */
const bare = (name: string) =>
  normalizeName(name)
    .replace(/\s+(jr|sr|ii|iii|iv)$/, "")
    .replace(/\b([a-z]) (?=[a-z]\b)/g, "$1");

/** Edits (insert, delete, replace) between two short strings. */
function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

/** Typos a name may have and still be the same person: one in a short name, two in a longer one. */
const close = (a: string, b: string) => distance(a, b) <= (Math.min(a.length, b.length) >= 6 ? 2 : 1);

export interface KnownPlayer {
  id: string;
  name: string;
  /** First and last seasons, as calendar years; a current player has no `to`. */
  from?: number;
  to?: number;
}

/**
 * ESPN id by English name, from players newest last (later entries win, so a current player beats a
 * retired one of the same name). Matches with or without accents, suffixes and initials' periods, and
 * then, for a misspelled name ("Andres Wiggins"), the one player with the same last name and a close first
 * name, or the same first name and a close last name, who was in the league in `year`.
 */
export function playerResolver(players: KnownPlayer[]): (name: string, year?: number) => string | undefined {
  const exact = new Map<string, string>();
  const loose = new Map<string, string>();
  const byLast = new Map<string, KnownPlayer[]>();
  const byFirst = new Map<string, KnownPlayer[]>();
  const parts = (name: string) => {
    const words = bare(name).split(" ");
    return { first: words.slice(0, -1).join(" "), last: words[words.length - 1] };
  };
  for (const p of players) {
    exact.set(normalizeName(p.name), p.id);
    loose.set(bare(p.name), p.id);
    const { first, last } = parts(p.name);
    byLast.set(last, [...(byLast.get(last) ?? []), p]);
    byFirst.set(first, [...(byFirst.get(first) ?? []), p]);
  }
  const playedIn = (p: KnownPlayer, year: number) => (p.from ?? 0) <= year + 1 && (p.to ?? 9999) >= year - 1;
  return (name, year) => {
    const found = exact.get(normalizeName(name)) ?? loose.get(bare(name));
    if (found || year === undefined) return found;
    const { first, last } = parts(name);
    if (!first || !last) return undefined;
    const candidates = [
      ...(byLast.get(last) ?? []).filter((p) => close(parts(p.name).first, first)),
      ...(byFirst.get(first) ?? []).filter((p) => close(parts(p.name).last, last)),
    ].filter((p) => playedIn(p, year));
    const ids = new Set(candidates.map((p) => p.id));
    return ids.size === 1 ? [...ids][0] : undefined;
  };
}

/**
 * Franchises' former names, by ESPN id and the calendar years they were used, so old notes ("from the New
 * Jersey Nets") find the franchise and show the name of the time.
 */
const ERAS: { id: string; full: string; city: string; nickname: string; from: number; to: number }[] = [
  { id: "17", full: "New Jersey Nets", city: "New Jersey", nickname: "Nets", from: 1977, to: 2012 },
  { id: "25", full: "Seattle SuperSonics", city: "Seattle", nickname: "SuperSonics", from: 1967, to: 2008 },
  { id: "29", full: "Vancouver Grizzlies", city: "Vancouver", nickname: "Grizzlies", from: 1995, to: 2001 },
  { id: "3", full: "New Orleans Hornets", city: "New Orleans", nickname: "Hornets", from: 2002, to: 2013 },
  {
    id: "3",
    full: "New Orleans/Oklahoma City Hornets",
    city: "New Orleans/Oklahoma City",
    nickname: "Hornets",
    from: 2005,
    to: 2007,
  },
  { id: "30", full: "Charlotte Bobcats", city: "Charlotte", nickname: "Bobcats", from: 2004, to: 2014 },
];

const inEra = (e: (typeof ERAS)[number], year?: number) => year === undefined || (year >= e.from && year <= e.to);

/** A franchise's name in a year, when it differs from today's ("New Jersey Nets" in 2010). */
export function eraName(id: string, year: number): string | undefined {
  return ERAS.find((e) => e.id === id && inEra(e, year) && !e.full.includes("/"))?.full;
}

export interface TeamNames {
  id: string;
  /** "Los Angeles" */
  location: string;
  /** "Lakers" */
  name: string;
  /** "LAL" */
  abbreviation: string;
}

/**
 * NBA team id by how a note names it: "Cleveland", "the Cleveland Cavaliers", "Cavaliers", "L.A. Clippers".
 * A city with two teams (Los Angeles) alone matches neither.
 */
export function teamResolver(teams: TeamNames[]): (text: string, year?: number) => string | undefined {
  const byName = new Map<string, string>();
  const cities = new Map<string, string[]>();
  for (const t of teams) {
    for (const key of [`${t.location} ${t.name}`, t.name, t.abbreviation]) byName.set(normalizeName(key), t.id);
    // ESPN writes the Clippers' city as "LA" or "L.A." in places.
    if (t.location === "Los Angeles" || t.location === "LA") {
      byName.set(normalizeName(`LA ${t.name}`), t.id);
      byName.set(normalizeName(`Los Angeles ${t.name}`), t.id);
    }
    // ESPN calls the Clippers' city "LA": still the same city as the Lakers'.
    const city = normalizeName(t.location === "LA" ? "Los Angeles" : t.location);
    cities.set(city, [...(cities.get(city) ?? []), t.id]);
  }
  return (text, year) => {
    const key = normalizeName(text.replace(/^the\s+/i, "")).replace(/^l a /, "la ");
    // A former name, in its years: "Seattle" in 2005 is the SuperSonics; a nickname then wins over today's
    // ("Hornets" in 2010 is New Orleans).
    const era = ERAS.find((e) => inEra(e, year) && [e.full, e.city, e.nickname].some((n) => normalizeName(n) === key));
    if (era && year !== undefined) return era.id;
    const named = byName.get(key);
    if (named) return named;
    const inCity = cities.get(key === "la" ? "los angeles" : key);
    return inCity?.length === 1 ? inCity[0] : undefined;
  };
}
