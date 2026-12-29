/**
 * The NBA players and teams an item is about: the Trending matcher's names (src/features/trending) over its
 * title and summary, then ESPN's own tags. Pure, unit tested in tests/unit/brief-tag.test.ts.
 */
import { type Lexicon, matchNba } from "@/features/trending/match";

export interface Tags {
  /** Most important first: named in the title, then the summary, then ESPN's tags. */
  players: string[];
  teams: string[];
}

const ordered = (...lists: (string[] | undefined)[]) => [...new Set(lists.flatMap((l) => l ?? []))];

/**
 * Tags an item. Every source is about the NBA, so a weak name ("Heat", "Magic") counts in its title; a feed that
 * mixes in other news (`strict`) must name a team or player outright, or the item is not about the NBA and
 * undefined comes back.
 */
export function tagItem(
  item: { title: string; summary?: string },
  lex: Lexicon,
  espn: Partial<Tags> = {},
  options: { strict?: boolean; teamOf?: (playerId: string) => string | undefined } = {},
): Tags | undefined {
  const title = matchNba(item.title, lex, !options.strict);
  const summary = item.summary ? matchNba(item.summary.slice(0, 600), lex, false) : undefined;
  const players = ordered(title?.players, summary?.players, espn.players);
  const named = ordered(title?.teams, summary?.teams, espn.teams);
  if (options.strict && !players.length && !named.length) return undefined;
  // A player's team counts too, so a story about him reaches a reader covering his team.
  const teams = ordered(
    named,
    players.flatMap((p) => options.teamOf?.(p) ?? []),
  );
  return { players, teams };
}
