/**
 * The feed's entries: ESPN's notes, with the notes of one trade put together. Each team in a trade may file
 * its own note (the Thunder and the Hawks each noted their Aaron Wiggins trade, and a three-team trade can
 * have three), so one trade is one entry, with what every team gets. Pure, unit tested in
 * tests/unit/transactions.test.ts.
 */
import type { Transaction } from "@/lib/nba/types";
import {
  type Asset,
  type Kind,
  kindsOf,
  parseSentence,
  type Resolvers,
  sentences,
  type TeamRef,
  teamsIn,
} from "./parse";

export interface Entry {
  date: string;
  /** One note, or every team's note of one trade. */
  notes: Transaction[];
  kinds: Kind[];
}

/** The resolvers for a note's year, so misspelled names match players of that time. */
export const forNote = (resolve: Resolvers, t: Transaction): Resolvers => ({
  ...resolve,
  year: Number(t.date.slice(0, 4)),
});

/**
 * Entries newest first. Trade notes of the same day go together when one names the other's team, directly
 * or through another note of the same trade.
 */
export function entries(list: Transaction[], resolve: Resolvers): Entry[] {
  const kinds = list.map((t) => kindsOf(t.note));
  const trade = list.map((t, i) => (kinds[i].includes("trade") ? tradeFacts(t, resolve) : undefined));
  // Union-find over the notes; a trade's notes share a root.
  const root = list.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length && list[j].date === list[i].date; j++) {
      const [a, b] = [trade[i], trade[j]];
      const [ta, tb] = [list[i].teamId, list[j].teamId];
      if (!a || !b || !ta || !tb || ta === tb) continue;
      // The same trade: each names the other's team, or both name the same player. One naming the other's
      // team isn't enough; a team often makes two trades in a day.
      const each = a.teams.includes(tb) && b.teams.includes(ta);
      // Or one note is a multi-team trade that covers every team in the other.
      const [sa, sb] = [new Set([ta, ...a.teams]), new Set([tb, ...b.teams])];
      const covers = (x: Set<string>, y: Set<string>) => x.size >= 3 && [...y].every((id) => x.has(id));
      const within = covers(sa, sb) || covers(sb, sa);
      const shared = [...a.people].some((p) => b.people.has(p));
      if (each || shared || within) root[find(j)] = find(i);
    }
  const groups = new Map<number, number[]>();
  list.forEach((_, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), i]));
  return [...groups.values()].map((ids) => ({
    date: list[ids[0]].date,
    notes: ids.map((i) => list[i]),
    kinds: [...new Set(ids.flatMap((i) => kinds[i]))],
  }));
}

/** The teams and players a trade note names. */
function tradeFacts(t: Transaction, resolve: Resolvers): { teams: string[]; people: Set<string> } {
  const at = forNote(resolve, t);
  const people = new Set<string>();
  const add = (list: Asset[] = []) => {
    for (const a of list) if (a.kind === "person" || a.kind === "rights") people.add(a.person.id ?? a.person.name);
  };
  for (const sentence of sentences(t.note)) {
    const s = parseSentence(sentence, at);
    if (s?.verb === "acquired" || s?.verb === "traded") {
      add(s.get);
      add(s.give);
    } else if (s?.verb === "multiTrade") {
      for (const leg of [...s.get, ...s.sent]) add(leg.assets);
    } else if (s?.verb === "received") add(s.assets);
  }
  return { teams: teamsIn(t.note, at), people };
}

/** A trade from all its notes: every team in it, and what each gets. */
export interface Deal {
  parties: { team: TeamRef; gets: Asset[] }[];
  /** Trade sentences that didn't parse, shown as written. */
  unread: { teamId?: string; sentence: string }[];
}

const teamKey = (t: TeamRef) => t.id ?? t.name.toLowerCase();
const assetKey = (a: Asset) =>
  a.kind === "person" || a.kind === "rights" ? `${a.kind}:${a.person.id ?? a.person.name}` : JSON.stringify(a);

/** The trade in an entry, or undefined when it has none (or no two teams can be told apart). */
export function dealOf(entry: Entry, resolve: Resolvers): Deal | undefined {
  if (!entry.kinds.includes("trade")) return undefined;
  const parties = new Map<string, { team: TeamRef; gets: Map<string, Asset> }>();
  const party = (team: TeamRef) => {
    const key = teamKey(team);
    if (!parties.has(key)) parties.set(key, { team, gets: new Map() });
    return parties.get(key)!;
  };
  const give = (team: TeamRef, list: Asset[] = []) => {
    const p = party(team);
    for (const a of list) p.gets.set(assetKey(a), a);
  };
  const unread: Deal["unread"] = [];
  for (const note of entry.notes) {
    const own: TeamRef | undefined = note.teamId ? { name: note.teamId, id: note.teamId } : undefined;
    const at = forNote(resolve, note);
    for (const sentence of sentences(note.note)) {
      const s = parseSentence(sentence, at);
      if (!own || !s || !["acquired", "traded", "multiTrade", "received"].includes(s.verb)) {
        if (/^(Acquired|Received|Traded|Sent)/.test(sentence)) {
          unread.push({ teamId: note.teamId, sentence });
          if (own) party(own);
          for (const id of teamsIn(sentence, at)) party({ name: id, id });
        }
        continue;
      }
      if (s.verb === "acquired") {
        give(own, s.get);
        if (s.from) give(s.from, s.multiTeam ? [] : s.give);
      } else if (s.verb === "traded") {
        give(own, s.get);
        give(s.to, s.give);
      } else if (s.verb === "multiTrade") {
        for (const leg of s.get) {
          give(own, leg.assets);
          if (leg.from) party(leg.from);
        }
        for (const leg of s.sent) give(leg.to, leg.assets);
      } else if (s.verb === "received") {
        give(s.team, s.assets);
        if (s.from) party(s.from);
      }
    }
  }
  if (parties.size < 2) return undefined;
  return { parties: [...parties.values()].map((p) => ({ team: p.team, gets: [...p.gets.values()] })), unread };
}
