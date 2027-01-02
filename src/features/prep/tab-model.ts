/**
 * The Prep tab's rules, kept pure so they are unit tested (tests/unit/prep-tab-model.test.ts): where a game's
 * prep stands, which game the tab centers on, and how the archive is grouped and searched.
 */
import type { Game } from "@/lib/nba/types";
import { dateTimeFormat } from "@/lib/intl";

/** Just what these rules read of a saved prep. */
export interface PrepStamp {
  id: string;
  createdAt: string;
  status: "running" | "done" | "partial" | "failed";
}

/**
 * Where a game's prep stands: none yet, being written, ready, written over a day ago (injury news and lineups
 * have moved since, so writing it again makes sense), or only partly written.
 */
export type PrepState = "none" | "writing" | "ready" | "outdated" | "incomplete";

/** A finished prep older than this, for a game still to come, is worth writing again. */
export const OUTDATED_AFTER_MS = 24 * 60 * 60 * 1000;

/** `preps` newest first. */
export function prepState(preps: readonly PrepStamp[], now: number): PrepState {
  if (preps.length === 0) return "none";
  if (preps[0].status === "running") return "writing";
  const done = preps.find((p) => p.status === "done");
  if (!done) return "incomplete";
  return now - Date.parse(done.createdAt) > OUTDATED_AFTER_MS ? "outdated" : "ready";
}

/** The prep a game's row opens: the newest finished one, else the newest. `preps` newest first. */
export function bestPrep<T extends PrepStamp>(preps: readonly T[]): T | undefined {
  return preps.find((p) => p.status === "done") ?? preps[0];
}

/** A game is archived once it is over; one on now or still to come stays on the tab. */
export function isOver(game: Pick<Game, "state">): boolean {
  return game.state === "post";
}

/** A game still worth preparing: not over, and not long past its tip-off (ESPN can be slow to call a game final). */
export function isAhead(game: Pick<Game, "state" | "date">, now: number): boolean {
  return game.state !== "post" && Date.parse(game.date) >= now - 4 * 60 * 60 * 1000;
}

/**
 * The game the tab centers on: the one asked for (by a prep or a game id) while it is still ahead, else her next
 * covered game, else the league's next game. `asked` is undefined when nothing was asked for.
 */
export function pickFocus<G extends Pick<Game, "id" | "state" | "date">>(
  asked: G | undefined,
  covered: readonly G[],
  league: readonly G[],
  now: number,
): { game: G; source: "asked" | "covered" | "league" } | undefined {
  if (asked && isAhead(asked, now)) {
    // Her own next game asked for by its id reads as her next game, not as a pick.
    return { game: asked, source: covered.find((g) => isAhead(g, now))?.id === asked.id ? "covered" : "asked" };
  }
  const mine = covered.find((g) => isAhead(g, now));
  if (mine) return { game: mine, source: "covered" };
  const next = league.find((g) => isAhead(g, now));
  return next ? { game: next, source: "league" } : undefined;
}

/** `YYYY-MM` of an instant in a time zone: the archive's month groups. */
export function monthIn(iso: string, timeZone: string): string {
  const parts = dateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(new Date(iso));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}`;
}

/** Items grouped by month, newest month first, each month's items newest first. */
export function groupByMonth<T extends { date: string }>(
  items: readonly T[],
  timeZone: string,
): { month: string; items: T[] }[] {
  const sorted = [...items].sort((a, b) => b.date.localeCompare(a.date));
  const groups: { month: string; items: T[] }[] = [];
  for (const item of sorted) {
    const month = monthIn(item.date, timeZone);
    const last = groups.at(-1);
    if (last?.month === month) last.items.push(item);
    else groups.push({ month, items: [item] });
  }
  return groups;
}

/** Lowercase, without accents or punctuation: what the archive's search compares. */
export function searchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ")
    .trim();
}

/** Whether a row's search keys (already `searchText`) match what she typed: every word somewhere in them. */
export function matchesQuery(keys: string, query: string): boolean {
  const words = searchText(query).split(" ").filter(Boolean);
  return words.every((w) => keys.includes(w));
}
