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

/**
 * ESPN id by English name, from players newest last (later entries win, so a current player beats a
 * retired one of the same name). Matches with or without accents and suffixes.
 */
export function playerResolver(players: { id: string; name: string }[]): (name: string) => string | undefined {
  const exact = new Map<string, string>();
  const loose = new Map<string, string>();
  for (const p of players) {
    exact.set(normalizeName(p.name), p.id);
    loose.set(bare(p.name), p.id);
  }
  return (name) => exact.get(normalizeName(name)) ?? loose.get(bare(name));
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
export function teamResolver(teams: TeamNames[]): (text: string) => string | undefined {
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
  return (text) => {
    const key = normalizeName(text.replace(/^the\s+/i, "")).replace(/^l a /, "la ");
    const named = byName.get(key);
    if (named) return named;
    const inCity = cities.get(key === "la" ? "los angeles" : key);
    return inCity?.length === 1 ? inCity[0] : undefined;
  };
}
