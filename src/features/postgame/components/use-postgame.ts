"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveMilestones } from "@/features/milestones/api";
import type { PostgameData } from "../page-data";
import { keepNewest } from "../status";
import type { LiveView, Mode, PollResult, QuestionSetView, RunView, SessionView, Usage } from "../types";

/** How often the page checks the game: inside the 20-30 seconds the checkpoints need. */
const POLL_MS = 25_000;
/** While a run is writing, sooner, so its sets show as soon as they are saved. */
const POLL_WRITING_MS = 4_000;

/** The new sets with the old, keeping what the database keeps (the 2 newest of each). */
const merge = (old: QuestionSetView[], fresh: QuestionSetView[]) => {
  const ids = new Set(old.map((s) => s.id));
  return keepNewest([...fresh.filter((s) => !ids.has(s.id)), ...old]);
};

/**
 * The game, its question sets, her runs, her session (it may be done by itself 2 hours after the final) and what
 * she has left, kept current while the page is open: checked every 25 seconds (every 4 while a run is writing, and
 * at once when the page comes back into view). A check at a key moment can refresh the questions she has (the
 * server decides).
 */
export function usePostgame(gameId: string, initial: PostgameData) {
  const [live, setLive] = useState<LiveView | undefined>(initial.live);
  const [mode, setMode] = useState<Mode>(initial.session.mode);
  const [sets, setSets] = useState(initial.sets);
  const [runs, setRuns] = useState<RunView[]>(initial.runs);
  const [failed, setFailed] = useState(false);
  const [rateLimitedUntil, setRateLimitedUntil] = useState<string>();
  const [session, setSession] = useState<SessionView>(initial.session);
  const [usage, setUsage] = useState<Usage>(initial.usage);
  const [milestones, setMilestones] = useState<LiveMilestones>();
  const since = useRef(initial.sets[0]?.createdAt);
  const busy = useRef(false);
  const writing = runs.some((r) => r.status === "running");

  const check = useCallback(async () => {
    // No connection: nothing to check (the page shows what it has, and checks again once it is back).
    if (busy.current || !navigator.onLine) return;
    busy.current = true;
    try {
      const query = since.current ? `?since=${encodeURIComponent(since.current)}` : "";
      const res = await fetch(`/api/games/${gameId}/postgame${query}`, { cache: "no-store" });
      if (!res.ok) {
        setFailed(true);
        return;
      }
      const body = (await res.json()) as PollResult;
      setFailed(false);
      if (body.live) setLive(body.live);
      setMode(body.mode);
      setRuns(body.runs);
      setRateLimitedUntil(body.rateLimitedUntil);
      if (body.session) setSession(body.session);
      if (body.usage) setUsage(body.usage);
      if (body.milestones) setMilestones(body.milestones);
      if (body.sets.length) {
        since.current = body.sets[0].createdAt > (since.current ?? "") ? body.sets[0].createdAt : since.current;
        setSets((old) => merge(old, body.sets));
      }
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
    }
  }, [gameId]);

  useEffect(() => {
    // The first check right away: the page may open at a checkpoint.
    const first = setTimeout(check, 1500);
    const timer = setInterval(check, writing ? POLL_WRITING_MS : POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [check, writing]);

  /** A run started here (her "Generate"): shown as writing until the checks pick it up. */
  const started = useCallback((run: RunView) => {
    setRuns((old) => [run, ...old.filter((r) => r.id !== run.id)]);
  }, []);

  return {
    live,
    mode,
    sets,
    runs,
    failed,
    rateLimitedUntil,
    session,
    setSession,
    usage,
    setUsage,
    milestones,
    check,
    started,
  };
}
