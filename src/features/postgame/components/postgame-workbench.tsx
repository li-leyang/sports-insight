"use client";

import { BadgeCheck, Check, ChevronDown, Copy, LifeBuoy, ShieldAlert, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { phaseAction, shortlistAction } from "../actions";
import { teamsToPrepare } from "../checkpoints";
import type { Phase } from "../inputs";
import type { PostgameData, RosterPlayer } from "../page-data";
import type { NoteView, PostgameError, QuestionSetView, RunView, SessionView } from "../types";
import { timeOf, rosterName } from "./labels";
import { LiveStrip } from "./live-strip";
import { NotesBar } from "./notes-bar";
import { QuestionSet } from "./question-set";
import { TeamPanel, type TeamInfo } from "./team-panel";
import { TranslationPanel } from "./translation-panel";
import { usePostgame } from "./use-postgame";

/** Google's terms for the Gemini API's free ("unpaid") tier: how it uses what is sent. */
const GEMINI_TERMS_URL = "https://aistudio.google.com/docs/terms#data-use-unpaid";

const STEPS: { phase: Phase; key: "shortlisting" | "awaiting_pr" | "confirmed" | "done" }[] = [
  { phase: "shortlisting", key: "shortlisting" },
  { phase: "awaiting_pr", key: "awaiting_pr" },
  { phase: "confirmed", key: "confirmed" },
  { phase: "done", key: "done" },
];

const stepIndex = (phase: Phase) => (phase === "fallback" ? 2 : STEPS.findIndex((s) => s.phase === phase));

/**
 * The post-game interview page's working part: the sideline notes on top, the game and its checkpoints, where
 * the interview stands (shortlist, with PR, PR's pick or the fallback, done), each team's shortlist and question
 * sets (the winner's only once it is over, the other's kept folded), the picked questions to copy, and the
 * answer's translation.
 */
export function PostgameWorkbench({
  gameId,
  teams,
  initial,
  configured,
}: {
  gameId: string;
  /** Away first, then home. */
  teams: [TeamInfo, TeamInfo];
  initial: PostgameData;
  configured: boolean;
}) {
  const { t, locale } = useI18n();
  const { live, mode, sets, runs, failed, rateLimitedUntil, started } = usePostgame(gameId, initial);
  const [session, setSession] = useState<SessionView>(initial.session);
  const [shortlist, setShortlist] = useState(initial.shortlist);
  const [notes, setNotes] = useState<NoteView[]>(initial.notes);
  const [picked, setPicked] = useState<string[]>([]);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [generating, setGenerating] = useState<Set<string>>(new Set());
  const [problem, setProblem] = useState<{ code: PostgameError | "full"; retryAt?: string }>();
  const [, startTransition] = useTransition();
  const [away, home] = teams;
  const abbr = {
    away: live?.away.abbreviation ?? away.abbreviation,
    home: live?.home.abbreviation ?? home.abbreviation,
  };

  const roster = (id: string): RosterPlayer[] => initial.rosters[id] ?? [];
  const playerById = useMemo(
    () => new Map(Object.values(initial.rosters).flatMap((list) => list.map((p) => [p.id, p] as const))),
    [initial.rosters],
  );
  const name = (id: string) => {
    const p = playerById.get(id);
    return p ? rosterName(p, locale) : id;
  };

  // Who to prepare (and who PR can assign): the winner once it is over, both while it is undecided late, else the
  // leader; before tip-off, either.
  const clock = live && {
    state: live.state,
    period: live.period,
    clock: live.clock,
    betweenPeriods: live.betweenPeriods,
    homeScore: live.home.score,
    awayScore: live.away.score,
  };
  const winner = live?.home.winner ? home.id : live?.away.winner ? away.id : undefined;
  const eligible =
    !clock || clock.state === "pre"
      ? [away.id, home.id]
      : teamsToPrepare(clock, { home: home.id, away: away.id }, winner);
  const final = live?.state === "post";
  const ordered: TeamInfo[] = eligible[0] === home.id ? [home, away] : [away, home];
  const shown = final ? ordered.filter((tm) => tm.id === (winner ?? eligible[0])) : ordered;
  const folded = final ? ordered.filter((tm) => !shown.includes(tm)) : [];

  const standing = (team: TeamInfo) => {
    if (!live || live.state === "pre") return undefined;
    const mine = team.id === home.id ? live.home.score : live.away.score;
    const theirs = team.id === home.id ? live.away.score : live.home.score;
    if (final)
      return mine > theirs
        ? t("postgame.team.won", { n: mine - theirs })
        : t("postgame.team.lost", { n: theirs - mine });
    if (mine === theirs) return t("postgame.team.tied");
    return mine > theirs
      ? t("postgame.team.leads", { n: mine - theirs })
      : t("postgame.team.trails", { n: theirs - mine });
  };

  // Picks in the order she picked them: the order she'll ask them.
  const pickedSet = useMemo(() => new Set(picked), [picked]);
  const toggle = (key: string) =>
    setPicked((old) => (old.includes(key) ? old.filter((k) => k !== key) : [...old, key]));
  const setById = useMemo(() => new Map(sets.map((s) => [s.id, s])), [sets]);
  const pickedQuestions = picked.flatMap((key) => {
    const [id, i] = key.split(":");
    const q = setById.get(id)?.questions[Number(i)];
    return q ? [q.question] : [];
  });
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  function onShortlist(teamId: string, playerId: string, on: boolean) {
    setProblem(undefined);
    setPending((old) => new Set(old).add(playerId));
    startTransition(async () => {
      const result = await shortlistAction({ gameId, teamId, playerId, on });
      setPending((old) => {
        const next = new Set(old);
        next.delete(playerId);
        return next;
      });
      if (result.ok) setShortlist(result.value);
      else setProblem({ code: result.error === "full" ? "full" : result.error === "not_ready" ? "not_ready" : "api" });
    });
  }

  async function generate(teamId: string, extra: { playerId?: string; trigger?: "manual" | "confirm" } = {}) {
    setProblem(undefined);
    setGenerating((old) => new Set(old).add(teamId));
    try {
      const res = await fetch(`/api/games/${gameId}/postgame/generate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ teamId, ...extra }),
      });
      const body = (await res.json().catch(() => ({}))) as { runId?: string; error?: PostgameError; retryAt?: string };
      if (!res.ok || !body.runId) {
        setProblem({ code: body.error ?? "api", retryAt: body.retryAt });
        return;
      }
      const run: RunView = {
        id: body.runId,
        trigger: extra.trigger ?? "manual",
        checkpoint: "manual",
        teamId,
        status: "running",
        startedAt: new Date().toISOString(),
      };
      started(run);
    } catch {
      setProblem({ code: "api" });
    } finally {
      setGenerating((old) => {
        const next = new Set(old);
        next.delete(teamId);
        return next;
      });
    }
  }

  function setPhase(phase: Phase, confirm?: { teamId: string; playerId: string }) {
    setProblem(undefined);
    const before = session;
    // At once on the page; the server follows.
    setSession({
      ...session,
      phase,
      ...(phase === "confirmed" && confirm
        ? { confirmed: { ...confirm, at: new Date().toISOString() } }
        : phase === "fallback" || phase === "done"
          ? {}
          : { confirmed: undefined }),
    });
    startTransition(async () => {
      const result = await phaseAction(
        phase === "confirmed" && confirm ? { gameId, phase, ...confirm } : { gameId, phase },
      );
      if (!result.ok) {
        setSession(before);
        setProblem({ code: result.error === "not_ready" ? "not_ready" : "api" });
        return;
      }
      setSession(result.value);
      // PR's pick: his latest set shows at once; a fresh one with the latest numbers follows.
      if (phase === "confirmed" && confirm && configured) {
        void generate(confirm.teamId, { playerId: confirm.playerId, trigger: "confirm" });
      }
    });
  }

  const confirmed = session.confirmed;
  const confirmedSets = confirmed
    ? sets.filter((s) => s.teamId === confirmed.teamId && s.playerId === confirmed.playerId)
    : [];
  const refreshing = confirmed
    ? runs.some((r) => r.teamId === confirmed.teamId && r.status === "running" && r.trigger === "confirm") ||
      generating.has(confirmed.teamId)
    : false;
  const fallbackTeam = shown[0]?.id;
  const fallbackSet: QuestionSetView | undefined = sets.find((s) => s.teamId === fallbackTeam && s.scenario === "team");
  const step = stepIndex(session.phase);
  const canConfirm = ["awaiting_pr", "confirmed", "fallback"].includes(session.phase);

  const panel = (team: TeamInfo) => (
    <TeamPanel
      key={team.id}
      team={team}
      roster={roster(team.id)}
      shortlist={shortlist}
      sets={sets}
      runs={runs}
      live={live}
      picked={pickedSet}
      onToggle={toggle}
      onShortlist={(playerId, on) => onShortlist(team.id, playerId, on)}
      onGenerate={() => void generate(team.id)}
      canConfirm={canConfirm && eligible.includes(team.id)}
      confirmedId={confirmed?.teamId === team.id ? confirmed.playerId : undefined}
      onConfirm={(playerId) => setPhase("confirmed", { teamId: team.id, playerId })}
      standing={standing(team)}
      pending={pending}
      generating={generating.has(team.id)}
    />
  );

  return (
    <div className="grid grid-cols-1 gap-4">
      <NotesBar gameId={gameId} notes={notes} onAdded={(n) => setNotes((old) => [...old, n])} abbr={abbr} />
      <LiveStrip
        live={live}
        mode={mode}
        sets={sets}
        runs={runs}
        failed={failed}
        names={{ away: away.name, home: home.name }}
      />

      {!configured && (
        <p role="alert" className="rounded-2xl bg-amber-300/10 px-4 py-3 text-sm text-amber-300">
          {t("postgame.notConfigured")}
        </p>
      )}

      <section
        aria-label={t("postgame.phase.label")}
        className="grid grid-cols-1 gap-3 rounded-[var(--radius-card)] glass p-4 sm:p-5"
      >
        <ol className="grid grid-cols-4 gap-1.5">
          {STEPS.map((s, i) => (
            <li
              key={s.key}
              aria-current={i === step ? "step" : undefined}
              className={cn(
                "flex h-9 min-w-0 items-center justify-center gap-1 rounded-full px-1.5 text-xs font-semibold",
                i === step
                  ? "bg-white text-ink-950"
                  : i < step
                    ? "bg-white/[0.1] text-white/70"
                    : "bg-white/[0.03] text-white/35",
              )}
            >
              {i < step && <Check className="size-3.5 shrink-0" aria-hidden />}
              <span className="truncate">
                {i === 2 && session.phase === "fallback"
                  ? t("postgame.phase.steps.fallback")
                  : t(`postgame.phase.steps.${s.key}`)}
              </span>
            </li>
          ))}
        </ol>
        <p className="text-sm text-white/70">
          {session.phase === "confirmed" && confirmed
            ? t("postgame.phase.hint.confirmed", { player: name(confirmed.playerId) })
            : t(`postgame.phase.hint.${session.phase}`)}
        </p>
        <div className="flex flex-wrap gap-2">
          {session.phase === "shortlisting" && (
            <Button type="button" onClick={() => setPhase("awaiting_pr")} disabled={!shortlist.length}>
              {t("postgame.phase.submit")}
            </Button>
          )}
          {(session.phase === "awaiting_pr" || session.phase === "confirmed") && (
            <Button type="button" variant="secondary" onClick={() => setPhase("fallback")}>
              <LifeBuoy className="size-4" />
              {t("postgame.phase.useFallback")}
            </Button>
          )}
          {(session.phase === "confirmed" || session.phase === "fallback") && (
            <Button type="button" variant="secondary" onClick={() => setPhase("done")}>
              <Check className="size-4" />
              {t("postgame.phase.finish")}
            </Button>
          )}
          {session.phase === "awaiting_pr" && (
            <Button type="button" variant="ghost" onClick={() => setPhase("shortlisting")}>
              {t("postgame.phase.back")}
            </Button>
          )}
          {session.phase === "done" && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setPhase(confirmed ? "confirmed" : "awaiting_pr", confirmed)}
            >
              {t("postgame.phase.reopen")}
            </Button>
          )}
        </div>
        {problem && (
          <p role="alert" className="text-sm text-rose-400">
            {problem.code === "full"
              ? t("postgame.shortlist.full", { max: 3 })
              : t(`postgame.errors.${problem.code}`, {
                  time: timeOf(problem.retryAt, locale),
                })}
          </p>
        )}
        {rateLimitedUntil && (
          <p role="alert" className="text-sm text-amber-300">
            {t("postgame.errors.rate_limited", {
              time: timeOf(rateLimitedUntil, locale),
            })}
          </p>
        )}
      </section>

      {confirmed && session.phase !== "shortlisting" && session.phase !== "awaiting_pr" && (
        <section
          aria-label={t("postgame.confirm.title")}
          className="grid grid-cols-1 gap-3 rounded-[var(--radius-card)] bg-gradient-to-br from-mint-400/15 via-ink-800/40 to-transparent p-4 ring-1 ring-mint-400/40 sm:p-5"
        >
          <header className="flex items-center gap-3">
            {playerById.get(confirmed.playerId)?.headshot ? (
              <Image
                src={playerById.get(confirmed.playerId)!.headshot!}
                alt=""
                width={56}
                height={56}
                className="size-14 shrink-0 rounded-full bg-white/10 object-cover object-top"
              />
            ) : (
              <BadgeCheck className="size-10 text-mint-400" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold tracking-wide text-mint-400 uppercase">
                {t("postgame.confirm.title")}
              </p>
              <h2 className="truncate text-xl font-bold">{name(confirmed.playerId)}</h2>
            </div>
            {refreshing && (
              <span
                role="status"
                className="shrink-0 rounded-full bg-sky-400/15 px-2.5 py-1 text-xs font-semibold text-sky-400"
              >
                {t("postgame.confirm.refreshing")}
              </span>
            )}
          </header>
          {confirmedSets[0] ? (
            <QuestionSet set={confirmedSets[0]} picked={pickedSet} onToggle={toggle} />
          ) : (
            <p className="text-sm text-white/55">
              {refreshing ? t("postgame.sets.writingFor") : t("postgame.sets.none")}
            </p>
          )}
        </section>
      )}

      {session.phase === "fallback" && (
        <section
          aria-label={t("postgame.sets.fallback")}
          className="grid grid-cols-1 gap-3 rounded-[var(--radius-card)] bg-gradient-to-br from-gold-400/15 via-ink-800/40 to-transparent p-4 ring-1 ring-gold-400/40 sm:p-5"
        >
          <header>
            <p className="text-xs font-semibold tracking-wide text-gold-400 uppercase">
              {t("postgame.fallback.title")}
            </p>
            <p className="text-sm text-white/65">{t("postgame.fallback.body")}</p>
          </header>
          {fallbackSet ? (
            <QuestionSet set={fallbackSet} picked={pickedSet} onToggle={toggle} />
          ) : (
            <p className="text-sm text-white/55">{t("postgame.sets.noneTeam")}</p>
          )}
        </section>
      )}

      <div className={cn("grid grid-cols-1 items-start gap-4", shown.length > 1 && "xl:grid-cols-2")}>
        {shown.map(panel)}
      </div>

      {folded.map((team) => {
        const kept = sets.filter((s) => s.teamId === team.id).length;
        return (
          <details key={team.id} className="group rounded-[var(--radius-card)] bg-white/[0.03]">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 px-4 text-sm text-white/60 sm:px-5 [&::-webkit-details-marker]:hidden">
              <ChevronDown className="size-4 shrink-0 transition group-open:rotate-180" aria-hidden />
              <span className="min-w-0 truncate">
                {kept === 1
                  ? t("postgame.team.foldedOne", { team: team.name })
                  : t("postgame.team.folded", { team: team.name, n: kept })}
              </span>
            </summary>
            <div className="px-2 pb-2 sm:px-3 sm:pb-3">{panel(team)}</div>
          </details>
        );
      })}

      <TranslationPanel
        gameId={gameId}
        speakers={shortlist.map((e) => ({ id: e.playerId, name: name(e.playerId) }))}
        defaultSpeaker={confirmed?.playerId}
        earlier={initial.translations}
      />

      <p
        role="note"
        className="flex items-start gap-2.5 rounded-2xl bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-white/50"
      >
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-white/40" aria-hidden />
        <span>
          {t("postgame.freeTierNotice")}{" "}
          <a
            href={GEMINI_TERMS_URL}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 hover:text-white/80"
          >
            {t("prep.freeTierTerms")}
          </a>
        </span>
      </p>

      {picked.length > 0 && (
        <div
          role="region"
          aria-label={t("postgame.picked.label")}
          className="fixed right-[calc(0.75rem+env(safe-area-inset-right))] bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.75rem)] left-[calc(0.75rem+env(safe-area-inset-left))] z-30 flex items-center gap-2 rounded-full bg-court-500 py-1.5 pr-1.5 pl-5 text-ink-950 shadow-[0_10px_30px_-10px_rgb(255_107_44/0.8)] lg:right-10 lg:bottom-6 lg:left-auto lg:w-[26rem]"
        >
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">
            {t("postgame.picked.count", { n: picked.length })}
          </span>
          <button
            type="button"
            onClick={() =>
              navigator.clipboard
                .writeText(pickedQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n"))
                .then(() => setCopied(true))
            }
            className="flex h-11 items-center gap-1.5 rounded-full bg-ink-950 px-4 text-sm font-semibold text-white transition active:scale-95"
          >
            {copied ? <Check className="size-4 text-mint-400" /> : <Copy className="size-4" />}
            <span aria-live="polite">{copied ? t("postgame.copied") : t("postgame.picked.copy")}</span>
          </button>
          <button
            type="button"
            onClick={() => setPicked([])}
            aria-label={t("postgame.picked.clear")}
            className="grid size-11 place-items-center rounded-full transition hover:bg-black/10"
          >
            <X className="size-5" />
          </button>
        </div>
      )}
    </div>
  );
}
