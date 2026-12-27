/**
 * League transactions for the feed: a year of ESPN's notes, filtered by month and team, and turned into
 * pieces to show (Chinese sentences with Chinese names, or ESPN's English, with players and teams linked).
 */
import "server-only";

import { cache } from "react";
import { allTimePlayers } from "@/features/players/all-time";
import type { Locale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import { playerZhName } from "@/i18n/player-names";
import { getAllPlayers, getTeams, getTransactions } from "@/lib/espn/client";
import type { Transaction } from "@/lib/nba/types";
import { kindOf, type Kind, type Resolvers, teamsIn } from "./parse";
import { renderNote, type Piece } from "./render";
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
  return all.filter(
    (t) =>
      (!month || t.date.startsWith(month)) &&
      (!team || t.teamId === team || (kindOf(t.note) === "trade" && teamsIn(t.note, resolve).includes(team))),
  );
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
  kind: Kind;
  pieces: Piece[];
}

/** Transactions as pieces to show in a language. */
export async function transactionItems(list: Transaction[], locale: Locale): Promise<TransactionItem[]> {
  const resolve = await resolvers();
  const names = { playerZh: playerZhName, teamZh: (id: string) => teamName({ id, name: id }, "zh", true) };
  return list.map((t) => ({ ...t, kind: kindOf(t.note), pieces: renderNote(t.note, locale, resolve, names).pieces }));
}
