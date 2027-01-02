/**
 * League transactions for the feed: a year of ESPN's notes, filtered by month and team, and turned into
 * pieces to show (Chinese sentences with Chinese names, or ESPN's English, with players and teams linked).
 */
import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import { allTimePlayer, allTimePlayers, headshotUrl } from "@/features/players/all-time";
import type { Locale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import { playerZhName } from "@/i18n/player-names";
import { dataset } from "@/lib/datasets";
import { getAllPlayers, getTeams, getTransactionsFetched } from "@/lib/espn/client";
import type { Cadence } from "@/lib/freshness";
import type { Transaction } from "@/lib/nba/types";
import { dealOf, type Entry, entries, forNote } from "./feed";
import { mayName, movesOf, type PlayerMove } from "./moves";
import { KINDS, type Kind, parseSentence, type Resolvers, sentences, teamsIn } from "./parse";
import { type AssetView, assetView, type Block, noteBlocks, type Piece, renderNote } from "./render";
import { playerResolver, teamResolver } from "./resolve";

/** How many calendar years the feed covers: this one and the four before (scripts/sync-transactions.mjs keeps those). */
const YEARS = 5;

/** The years the feed covers, newest first. `today` is `YYYY-MM-DD`. */
export function transactionYears(today: string): number[] {
  const thisYear = Number(today.slice(0, 4));
  return Array.from({ length: YEARS }, (_, i) => thisYear - i);
}

export interface TransactionQuery {
  year: number;
  /** 1-12, or every month. */
  month?: number;
  /** ESPN team id, or every team. */
  team?: string;
}

type SavedNote = { date: string; team?: string; note: string };

/**
 * A finished year, saved by `npm run sync:transactions`: the freshest copy (src/lib/datasets.ts), with when ESPN
 * was read; undefined if not saved yet.
 */
async function savedYear(year: number) {
  const bundled = await import(`../../../data/transactions/${year}.json`).then(
    (file: { default: unknown }) => file.default,
    () => undefined,
  );
  return dataset(`transactions-${year}`, bundled, (file) => {
    const list = (file as { transactions?: SavedNote[] } | undefined)?.transactions;
    return Array.isArray(list) ? list : undefined;
  }).catch(() => undefined);
}

/** A year's notes as read, with when and how often they are refreshed, for the "Updated" stamp. */
export interface YearRead {
  notes: Transaction[];
  fetchedAt?: string;
  cadence: Cadence;
  failed: boolean;
}

/**
 * A year's notes: past years from the saved copy, so only the current year (and last year in January, until the
 * sync saves it) asks ESPN.
 */
export async function yearOf(year: number, today: string): Promise<YearRead> {
  const current = year >= Number(today.slice(0, 4));
  const saved = current ? undefined : await savedYear(year);
  if (saved) {
    return {
      notes: saved.data.map((t) => ({ date: t.date, teamId: t.team, note: t.note })),
      fetchedAt: saved.fetchedAt,
      cadence: "final",
      failed: saved.failed,
    };
  }
  const read = await getTransactionsFetched(year, current);
  return { notes: read.data, fetchedAt: read.fetchedAt, cadence: current ? "minutes" : "final", failed: false };
}

/**
 * A year's entries, newest first, for a month and a team: the team's own notes, and trades that name it,
 * with each trade's notes together. `today` is `YYYY-MM-DD`.
 */
export async function findTransactions(query: TransactionQuery, today: string): Promise<Entry[]> {
  const [{ notes: all }, resolve] = await Promise.all([yearOf(query.year, today), resolvers()]);
  const month = query.month ? `${query.year}-${String(query.month).padStart(2, "0")}` : undefined;
  const team = query.team;
  const found = entries(month ? all.filter((t) => t.date.startsWith(month)) : all, resolve);
  if (!team) return found;
  return found.filter((e) =>
    e.notes.some(
      (t) => t.teamId === team || (e.kinds.includes("trade") && teamsIn(t.note, forNote(resolve, t)).includes(team)),
    ),
  );
}

/** How many entries have each kind of move (one with a signing and a release counts for both). */
export function kindCounts(list: Entry[]): Record<Kind, number> {
  const counts = Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<Kind, number>;
  for (const e of list) for (const k of e.kinds) counts[k]++;
  return counts;
}

/**
 * Every entry from `since` (`YYYY-MM-DD`) to `today`, newest first, for the league or one team: the last two
 * weeks reach into last year early in January.
 */
export async function recentTransactions(today: string, since: string, team?: string): Promise<Entry[]> {
  const years = [...new Set([Number(since.slice(0, 4)), Number(today.slice(0, 4))])];
  const found = await Promise.all(years.reverse().map((year) => findTransactions({ year, team }, today)));
  return found.flat().filter((e) => e.date >= since && e.date <= today);
}

/** The newest `n` entries, for the league or one team, reaching into last year early in January. */
export async function latestTransactions(today: string, n: number, team?: string): Promise<Entry[]> {
  const year = Number(today.slice(0, 4));
  const latest = await findTransactions({ year, team }, today);
  if (latest.length >= n) return latest.slice(0, n);
  return [...latest, ...(await findTransactions({ year: year - 1, team }, today))].slice(0, n);
}

/**
 * Who's who in the notes: everyone who has played (later careers win a shared name, and careers let a
 * misspelled name match a player of the time), then today's rosters, and the 30 teams. Built once per request.
 */
const resolvers = cache(async (): Promise<Resolvers> => {
  const [rostered, teams] = await Promise.all([getAllPlayers(), getTeams()]);
  const former = [...allTimePlayers()].sort((a, b) => (a.to ?? 0) - (b.to ?? 0));
  return {
    player: playerResolver([
      ...former.map((p) => ({ id: p.id, name: p.en, from: p.from, to: p.to })),
      ...rostered.map((p) => ({ id: p.id, name: p.name })),
    ]),
    team: teamResolver(
      teams.map((t) => ({ id: t.id, location: t.location, name: t.shortName, abbreviation: t.abbreviation })),
    ),
  };
});

/** Headshots by ESPN id: today's rosters, and former players ESPN has a photo of. */
const photos = cache(async (): Promise<(id: string) => string | undefined> => {
  const rostered = new Map((await getAllPlayers()).flatMap((p) => (p.headshot ? [[p.id, p.headshot] as const] : [])));
  return (id) => rostered.get(id) ?? (allTimePlayer(id)?.photo ? headshotUrl(id) : undefined);
});

/** Gives every player named in the pieces their photo. */
function withPhotos(pieces: Piece[], photo: (id: string) => string | undefined): Piece[] {
  return pieces.map((p) => ("player" in p && p.player.id ? { player: { ...p.player, photo: photo(p.player.id) } } : p));
}

/** One team in a trade, and what it gets. */
export interface DealSide {
  team: { id?: string; name: string };
  gets: AssetView[];
}

export interface TransactionItem {
  date: string;
  kinds: Kind[];
  /** The trade, with every team in it (two, or three or more for a multi-team trade). */
  deal?: DealSide[];
  /** The sentences to show as text, with the team whose note they are from. */
  blocks: { teamId?: string; block: Block }[];
  /** ESPN's notes this entry comes from, as written. */
  sources: Transaction[];
}

/** Entries as items to show in a language, with players' photos. */
export async function transactionItems(list: Entry[], locale: Locale): Promise<TransactionItem[]> {
  const [resolve, photo] = await Promise.all([resolvers(), photos()]);
  const names = { playerZh: playerZhName, teamZh: (id: string) => teamName({ id, name: id }, "zh", true) };
  const asset = (a: AssetView): AssetView =>
    "player" in a
      ? { player: { ...a.player, photo: a.player.id ? photo(a.player.id) : undefined } }
      : { pieces: withPhotos(a.pieces, photo) };
  return list.map((entry) => {
    const deal = dealOf(entry, resolve);
    const blocks = entry.notes.flatMap((t) =>
      noteBlocks(t.note, locale, forNote(resolve, t), names)
        // A trade's parsed sentences are in its sides.
        .filter((b) => !(deal && b.kind === "trade" && b.parsed))
        .map((block) => ({ teamId: t.teamId, block: { ...block, pieces: withPhotos(block.pieces, photo) } })),
    );
    return {
      date: entry.date,
      kinds: entry.kinds,
      deal: deal?.parties.map((p) => ({
        team: p.team,
        gets: p.gets.map((a) => asset(assetView(a, locale, forNote(resolve, entry.notes[0]), names))),
      })),
      blocks,
      sources: entry.notes,
    };
  });
}

/** An entry for the Today brief: ESPN's notes, what kinds of move, and who and which teams. */
export interface BriefTransaction {
  /** Stable while the entry's notes stay the same. */
  key: string;
  date: string;
  kinds: Kind[];
  notes: Transaction[];
  players: string[];
  teams: string[];
}

/** People named in a parsed sentence (players and staff), not the teams ("from", "to", "team", "by"). */
function peopleIn(node: unknown, out: Set<string>): void {
  if (Array.isArray(node)) for (const x of node) peopleIn(x, out);
  else if (node && typeof node === "object")
    for (const [k, v] of Object.entries(node)) {
      if (["from", "to", "team", "by"].includes(k)) continue;
      if ((k === "person" || k === "people") && v) {
        for (const p of Array.isArray(v) ? v : [v]) if ((p as { id?: string }).id) out.add((p as { id: string }).id);
      } else peopleIn(v, out);
    }
}

/** A short, stable key from the notes' text (FNV-1a). */
function hashOf(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}

/**
 * The league's moves from `since` to `today` (`YYYY-MM-DD`), for the brief: trades with every team's notes
 * together, signings, releases and the like; G League assignments and recalls are left out.
 */
export async function briefTransactions(today: string, since: string): Promise<BriefTransaction[]> {
  const [list, resolve] = await Promise.all([recentTransactions(today, since), resolvers()]);
  return list
    .filter((e) => e.kinds.some((k) => k !== "gLeague"))
    .map((e) => {
      const people = new Set<string>();
      const teams = new Set<string>();
      for (const n of e.notes) {
        const at = forNote(resolve, n);
        if (n.teamId) teams.add(n.teamId);
        for (const id of teamsIn(n.note, at)) teams.add(id);
        for (const s of sentences(n.note)) peopleIn(parseSentence(s, at), people);
      }
      return {
        key: `${e.date}:${hashOf(e.notes.map((n) => `${n.teamId}|${n.note}`).join("\n"))}`,
        date: e.date,
        kinds: e.kinds,
        notes: e.notes,
        players: [...people],
        teams: [...teams],
      };
    });
}

/** ESPN's notes as sentences to show in a language, with players' photos (see renderNote). */
export async function notePieces(notes: Transaction[], locale: Locale): Promise<Piece[]> {
  const [resolve, photo] = await Promise.all([resolvers(), photos()]);
  const names = { playerZh: playerZhName, teamZh: (id: string) => teamName({ id, name: id }, "zh", true) };
  return notes.flatMap((n, i) => [
    ...(i && locale === "en" ? [{ text: " " }] : []),
    ...withPhotos(renderNote(n.note, locale, forNote(resolve, n), names).pieces, photo),
  ]);
}

/** ESPN's notes go back to 2001. */
const FIRST_NOTES_YEAR = 2001;

export interface PlayerMoves {
  moves: PlayerMove[];
  /** A year's notes couldn't be read, so moves of that year may be missing. */
  failed: boolean;
}

/**
 * A player's moves in ESPN's notes (src/features/transactions/moves.ts), oldest first, from the year `since` (his
 * first season's start) to `today` (`YYYY-MM-DD`). Years before the last five are read from ESPN once and kept
 * for weeks (src/lib/espn/client.ts), so this asks ESPN for at most the current year.
 */
export async function playerMoves(
  player: { id: string; name: string },
  since: number,
  today: string,
): Promise<PlayerMoves> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(`espn:player:${player.id}`, `espn:transactions:${today.slice(0, 4)}`);
  const last = Number(today.slice(0, 4));
  const first = Math.max(FIRST_NOTES_YEAR, since);
  const years = Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i);
  let failed = false;
  const read: (YearRead | undefined)[] = [];
  // A few years at a time: on a cold cache each is one large request to ESPN.
  for (let i = 0; i < years.length; i += 6)
    read.push(
      ...(await Promise.all(
        years.slice(i, i + 6).map((year) =>
          yearOf(year, today).catch((error: unknown) => {
            console.error(error);
            failed = true;
            return undefined;
          }),
        ),
      )),
    );
  const resolve = await resolvers();
  const notes = read.flatMap((y) => y?.notes ?? []).filter((n) => mayName(n.note, player.name));
  return { moves: movesOf(notes, player.id, resolve), failed };
}
