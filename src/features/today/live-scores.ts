"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { ScoreRow } from "./scoreboard";

/** How often scores are checked while a game is on (or due to start). */
const POLL_MS = 20_000;

/**
 * The reader's day on the league scoreboard, kept current: while one of the `watched` games is on, or past
 * its tip-off time and still listed as to come (it may tip late), `/api/scoreboard` is checked every 20
 * seconds, and only while the page is in view. With nothing watched on or due, it never checks.
 */
export function useLiveScores(
  initial: ScoreRow[],
  locale: Locale,
  watched: (row: ScoreRow) => boolean = () => true,
): ScoreRow[] {
  return useScoreboard(initial, undefined, locale, watched).rows;
}

/**
 * The same, with when ESPN's scoreboard behind the rows was read (ISO): the server's read at first, then each
 * check's, so the stamp next to the scores stays true while they move.
 */
export function useScoreboard(
  initial: ScoreRow[],
  initialAt: string | undefined,
  locale: Locale,
  watched: (row: ScoreRow) => boolean = () => true,
  /** The server couldn't read the scoreboard: ask until a read comes back. */
  unread = false,
): { rows: ScoreRow[]; fetchedAt?: string; live: boolean; unread: boolean } {
  const [{ rows, fetchedAt, missing }, setBoard] = useState<{ rows: ScoreRow[]; fetchedAt?: string; missing: boolean }>(
    { rows: initial, fetchedAt: initialAt, missing: unread },
  );
  // Set once a watched game still listed as to come reaches its tip-off time.
  const [due, setDue] = useState(false);
  const mine = rows.filter(watched);
  const live = mine.some((r) => r.state === "in");
  const waiting = mine.filter((r) => r.state === "pre");
  const active = live || (due && waiting.length > 0) || missing;
  const nextStart = waiting.length ? Math.min(...waiting.map((r) => Date.parse(r.start))) : undefined;

  useEffect(() => {
    if (nextStart === undefined) return;
    const timer = setTimeout(() => setDue(true), Math.min(Math.max(0, nextStart - Date.now()), 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [nextStart]);

  useEffect(() => {
    if (!active) return;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const res = await fetch(`/api/scoreboard?locale=${locale}`, { cache: "no-store" }).catch(() => undefined);
      if (!res?.ok) return;
      const board = (await res.json()) as { rows: ScoreRow[]; fetchedAt?: string };
      setBoard((was) => ({ rows: board.rows, fetchedAt: board.fetchedAt ?? was.fetchedAt, missing: false }));
    };
    check();
    const timer = setInterval(check, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, locale]);

  return { rows, fetchedAt, live, unread: missing };
}
