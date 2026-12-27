/**
 * League transactions for the feed: a year of ESPN's notes, filtered by month and team, and turned into
 * pieces to show (Chinese sentences with Chinese names, or ESPN's English, with players and teams linked).
 */
import "server-only";

import { cache } from "react";
import { allTimePlayer, allTimePlayers, headshotUrl } from "@/features/players/all-time";
import type { Locale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import { playerZhName } from "@/i18n/player-names";
import { getAllPlayers, getTeams, getTransactions } from "@/lib/espn/client";
import type { Transaction } from "@/lib/nba/types";
import { KINDS, type Kind, kindsOf, type Resolvers, teamsIn } from "./parse";
import { type AssetView, type Block, noteBlocks, type Piece } from "./render";
import { playerResolver, teamResolver } from "./resolve";

/** The first calendar year ESPN has in full. */
export const FIRST_YEAR = 2001;

export interface TransactionQuery {
  year: number;
  /** 1-12, or every month. */
  month?: number;
  /** ESPN team id, or every team. */
  team?: string;
}

/**
 * A year's transactions, newest first, for a month and a team: the team's own, and trades filed under the
 * other team that name it. `today` is `YYYY-MM-DD`.
 */
export async function findTransactions(query: TransactionQuery, today: string): Promise<Transaction[]> {
  const [all, resolve] = await Promise.all([
    getTransactions(query.year, query.year === Number(today.slice(0, 4))),
    resolvers(),
  ]);
  const month = query.month ? `${query.year}-${String(query.month).padStart(2, "0")}` : undefined;
  const team = query.team;
  return all.filter((t) => {
    if (month && !t.date.startsWith(month)) return false;
    return !team || t.teamId === team || (kindsOf(t.note).includes("trade") && teamsIn(t.note, resolve).includes(team));
  });
}

/** How many notes have each kind of move (a note with a signing and a release counts for both). */
export function kindCounts(list: Transaction[]): Record<Kind, number> {
  const counts = Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<Kind, number>;
  for (const t of list) for (const k of kindsOf(t.note)) counts[k]++;
  return counts;
}

/** The newest `n` transactions, for the league or one team, reaching into last year early in January. */
export async function latestTransactions(today: string, n: number, team?: string): Promise<Transaction[]> {
  const year = Number(today.slice(0, 4));
  const latest = await findTransactions({ year, team }, today);
  if (latest.length >= n) return latest.slice(0, n);
  return [...latest, ...(await findTransactions({ year: year - 1, team }, today))].slice(0, n);
}

/**
 * Who's who in the notes: everyone who has played (later careers win a shared name), then today's rosters,
 * and the 30 teams. Built once per request.
 */
const resolvers = cache(async (): Promise<Resolvers> => {
  const [rostered, teams] = await Promise.all([getAllPlayers(), getTeams()]);
  const former = [...allTimePlayers()].sort((a, b) => (a.to ?? 0) - (b.to ?? 0));
  return {
    player: playerResolver([...former.map((p) => ({ id: p.id, name: p.en })), ...rostered]),
    team: teamResolver(
      teams.map((t) => ({ id: t.id, location: t.location, name: t.shortName, abbreviation: t.abbreviation })),
    ),
  };
});

export interface TransactionItem extends Transaction {
  kinds: Kind[];
  blocks: Block[];
}

/** Headshots by ESPN id: today's rosters, and former players ESPN has a photo of. */
const photos = cache(async (): Promise<(id: string) => string | undefined> => {
  const rostered = new Map((await getAllPlayers()).flatMap((p) => (p.headshot ? [[p.id, p.headshot] as const] : [])));
  return (id) => rostered.get(id) ?? (allTimePlayer(id)?.photo ? headshotUrl(id) : undefined);
});

/** Gives every player named in the pieces their photo. */
function withPhotos(pieces: Piece[], photo: (id: string) => string | undefined): Piece[] {
  return pieces.map((p) => ("player" in p && p.player.id ? { player: { ...p.player, photo: photo(p.player.id) } } : p));
}

/** Transactions as blocks to show in a language, with players' photos. */
export async function transactionItems(list: Transaction[], locale: Locale): Promise<TransactionItem[]> {
  const [resolve, photo] = await Promise.all([resolvers(), photos()]);
  const names = { playerZh: playerZhName, teamZh: (id: string) => teamName({ id, name: id }, "zh", true) };
  const asset = (a: AssetView): AssetView =>
    "player" in a
      ? { player: { ...a.player, photo: a.player.id ? photo(a.player.id) : undefined } }
      : { pieces: withPhotos(a.pieces, photo) };
  return list.map((t) => ({
    ...t,
    kinds: kindsOf(t.note),
    blocks: noteBlocks(t.note, locale, resolve, names).map((b) => ({
      ...b,
      pieces: withPhotos(b.pieces, photo),
      trade: b.trade && { ...b.trade, ours: b.trade.ours.map(asset), theirs: b.trade.theirs.map(asset) },
    })),
  }));
}
