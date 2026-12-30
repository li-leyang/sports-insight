"use client";

import { CalendarClock, Check, CircleCheckBig, Copy, Lock, RotateCcw, ShieldAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { doneAction, interviewTeamAction, prPickAction, shortlistAction } from "../actions";
import type { PostgameData, RosterPlayer } from "../page-data";
import { interviewStatus, interviewTeam, teamsToPrepare } from "../status";
import type { NoteView, PostgameError, RunView, SessionView } from "../types";
import { type GenerateNotice, GenerateCard } from "./generate-card";
import { rosterName } from "./labels";
import { LiveStrip } from "./live-strip";
import { NotesBar } from "./notes-bar";
import { PlayerPicker } from "./player-picker";
import { TeamTile, type TeamInfo } from "./player-bits";
import { SelectedPlayers } from "./selected-players";
import { TranslationPanel } from "./translation-panel";
import { usePostgame } from "./use-postgame";

/** Google's terms for the Gemini API's free ("unpaid") tier: how it uses what is sent. */
const GEMINI_TERMS_URL = "https://aistudio.google.com/docs/terms#data-use-unpaid";

/**
 * The post-game interview workspace for one game. Before tip-off it only says when it opens. From tip-off: her
 * sideline notes, the game, the team she interviews (hers to change until the final), the one button that writes
 * questions for everyone she ticked, those players with their questions (PR's pick first) and each team's own,
 * the rosters to tick from, the answer's translation, and finishing the interview. Once done it is read-only,
 * with the translation still at hand.
 */
export function PostgameWorkbench({
  gameId,
  teams,
  tipOff,
  scheduled,
  initial,
  configured,
}: {
  gameId: string;
  /** Away first, then home. */
  teams: [TeamInfo, TeamInfo];
  /** Tip-off in her words ("12月30日周二 10:00"), for before the game. */
  tipOff: string;
  /** The game as the schedule has it, for when ESPN's live game can't be read. */
  scheduled: { state: "pre" | "in" | "post"; date: string };
  initial: PostgameData;
  configured: boolean;
}) {
  const { t, locale } = useI18n();
  const { live, mode, sets, runs, failed, session, setSession, usage, setUsage, check, started } = usePostgame(
    gameId,
    initial,
  );
  const [ticked, setTicked] = useState(initial.shortlist);
  const [notes, setNotes] = useState<NoteView[]>(initial.notes);
  const [picked, setPicked] = useState<string[]>([]);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<GenerateNotice>();
  const [problem, setProblem] = useState<PostgameError | "full">();
  const [, startTransition] = useTransition();
  const router = useRouter();
  const [away, home] = teams;
  const abbr = {
    away: live?.away.abbreviation ?? away.abbreviation,
    home: live?.home.abbreviation ?? home.abbreviation,
  };

  // Now, for the status: ticks over each check of the game, so the page closes by itself 2 hours after the final.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const game = {
    state: live?.state ?? scheduled.state,
    date: scheduled.date,
    endedAt: live?.endedAt ?? session.endedAt,
  };
  const status = interviewStatus(game, session, now);

  const playerById = useMemo(
    () => new Map(Object.values(initial.rosters).flatMap((list) => list.map((p) => [p.id, p] as const))),
    [initial.rosters],
  );
  const player = (id: string): RosterPlayer => playerById.get(id) ?? { id, name: id };

  const clock = live && {
    state: live.state,
    period: live.period,
    clock: live.clock,
    betweenPeriods: live.betweenPeriods,
    homeScore: live.home.score,
    awayScore: live.away.score,
  };
  const ids = { home: home.id, away: away.id };
  const winner = live?.home.winner ? home.id : live?.away.winner ? away.id : undefined;
  const final = live?.state === "post";
  const interviewId = clock ? interviewTeam(clock, ids, session.interviewTeamId, winner) : session.interviewTeamId;
  const prepared = clock ? teamsToPrepare(clock, ids, session.interviewTeamId, winner) : [];
  // The interviewed team first; the other one too when she ticked someone on it or it has questions.
  const ordered = interviewId === away.id ? [away, home] : [home, away];
  const shown = ordered.filter(
    (team) =>
      team.id === interviewId ||
      prepared.includes(team.id) ||
      ticked.some((e) => e.teamId === team.id) ||
      sets.some((s) => s.teamId === team.id),
  );
  // What a press writes: each ticked player, and the teams she prepares or has players on.
  const pressing = ordered.filter((team) => prepared.includes(team.id) || ticked.some((e) => e.teamId === team.id));
  const pressTeams = (pressing.length ? pressing : ordered.slice(0, 1)).map((team) => team.name);
  const writing = sending || runs.some((r) => r.status === "running");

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

  function onTick(teamId: string, playerId: string, on: boolean) {
    setProblem(undefined);
    setNotice(undefined);
    setPending((old) => new Set(old).add(playerId));
    // At once on the page; the server follows. Ticking never writes questions by itself.
    const before = ticked;
    setTicked((old) =>
      on ? [...old, { teamId, playerId, slot: 4 + old.length }] : old.filter((e) => e.playerId !== playerId),
    );
    startTransition(async () => {
      const result = await shortlistAction({ gameId, teamId, playerId, on });
      setPending((old) => {
        const next = new Set(old);
        next.delete(playerId);
        return next;
      });
      if (result.ok) setTicked(result.value);
      else {
        setTicked(before);
        setProblem(result.error === "full" ? "full" : result.error === "not_ready" ? "not_ready" : "api");
      }
      if (!on && session.confirmed?.playerId === playerId) onPrPick(null);
    });
  }

  function changeSession(
    next: Partial<SessionView>,
    save: () => Promise<{ ok: true; value: SessionView } | { ok: false; error: string }>,
    then?: () => void,
  ) {
    setProblem(undefined);
    const before = session;
    setSession({ ...session, ...next });
    startTransition(async () => {
      const result = await save();
      if (!result.ok) {
        setSession(before);
        setProblem(result.error === "not_ready" ? "not_ready" : "api");
        return;
      }
      setSession(result.value);
      then?.();
    });
  }

  function onInterviewTeam(teamId: string) {
    setNotice(undefined);
    changeSession({ interviewTeamId: teamId }, () => interviewTeamAction({ gameId, teamId }));
  }

  function onPrPick(pick: { teamId: string; playerId: string } | null) {
    // PR's pick is who she interviews: his team becomes the interviewed one. Nothing is written by itself.
    changeSession(
      pick
        ? { confirmed: { ...pick, at: new Date().toISOString() }, interviewTeamId: pick.teamId }
        : { confirmed: undefined },
      () => prPickAction({ gameId, pick }),
    );
  }

  function onDone(done: boolean) {
    changeSession(
      done ? { doneAt: new Date().toISOString(), doneBy: "user" } : { doneAt: undefined, doneBy: undefined },
      () => doneAction({ gameId, done }),
      // The header's status pill is the server's.
      () => router.refresh(),
    );
  }

  async function generate(force: boolean) {
    setProblem(undefined);
    setNotice(undefined);
    setSending(true);
    try {
      const res = await fetch(`/api/games/${gameId}/postgame/generate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ force }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        runId?: string;
        current?: boolean;
        error?: PostgameError;
        retryAt?: string;
      };
      if (body.current) {
        setNotice({ code: "current" });
        return;
      }
      if (!res.ok || !body.runId) {
        setNotice({ code: body.error ?? "api", retryAt: body.retryAt });
        return;
      }
      const run: RunView = {
        id: body.runId,
        trigger: "manual",
        checkpoint: "manual",
        status: "running",
        startedAt: new Date().toISOString(),
      };
      started(run);
      // One run fewer, at once; the next check has the database's count.
      setUsage((old) => ({
        ...old,
        questions: {
          ...old.questions,
          hourLeft: Math.max(0, old.questions.hourLeft - 1),
          dayLeft: Math.max(0, old.questions.dayLeft - 1),
        },
      }));
    } catch {
      setNotice({ code: "api" });
    } finally {
      setSending(false);
    }
  }

  const header = (
    <>
      <NotesBar gameId={gameId} notes={notes} onAdded={(n) => setNotes((old) => [...old, n])} abbr={abbr} />
      <LiveStrip live={live} mode={mode} failed={failed} names={{ away: away.name, home: home.name }} />
    </>
  );

  const translation = (
    <TranslationPanel
      gameId={gameId}
      speakers={ticked.map((e) => ({ id: e.playerId, name: rosterName(player(e.playerId), locale) }))}
      defaultSpeaker={session.confirmed?.playerId}
      earlier={initial.translations}
      usage={usage}
      onRun={() => void check()}
    />
  );

  const notice_ = (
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
  );

  if (status === "upcoming") {
    return (
      <section
        aria-labelledby="postgame-upcoming"
        className="grid justify-items-center gap-3 rounded-[var(--radius-card)] glass px-5 py-10 text-center"
      >
        <span className="grid size-14 place-items-center rounded-2xl bg-white/[0.06]">
          <CalendarClock className="size-7 text-white/70" aria-hidden />
        </span>
        <h2 id="postgame-upcoming" className="text-xl font-bold">
          {t("postgame.upcoming.title")}
        </h2>
        <p className="max-w-sm text-base text-white/65">{t("postgame.upcoming.body", { time: tipOff })}</p>
      </section>
    );
  }

  const selected = (
    <SelectedPlayers
      teams={shown}
      interviewTeamId={interviewId}
      ticked={ticked}
      player={player}
      sets={sets}
      live={live}
      confirmedId={session.confirmed?.playerId}
      picked={pickedSet}
      onToggle={toggle}
      onPrPick={onPrPick}
      onRemove={(playerId) => {
        const e = ticked.find((x) => x.playerId === playerId);
        if (e) onTick(e.teamId, playerId, false);
      }}
      writing={writing}
      readOnly={status === "done"}
    />
  );

  return (
    <div className="grid grid-cols-1 gap-4">
      {status === "done" ? (
        <DoneBanner
          by={session.doneBy}
          canReopen={interviewStatus(game, undefined, now) === "live"}
          onReopen={() => onDone(false)}
        />
      ) : (
        header
      )}

      {!configured && (
        <p role="alert" className="rounded-2xl bg-amber-300/10 px-4 py-3 text-sm text-amber-300">
          {t("postgame.notConfigured")}
        </p>
      )}
      {problem && (
        <p role="alert" className="rounded-2xl bg-rose-400/10 px-4 py-3 text-sm text-rose-400">
          {problem === "full" ? t("postgame.picker.full", { max: 3 }) : t(`postgame.errors.${problem}`, { time: "" })}
        </p>
      )}

      {status === "live" && (
        <>
          <section
            aria-labelledby="postgame-team"
            className="grid grid-cols-1 gap-3 rounded-[var(--radius-card)] glass p-4 sm:p-5"
          >
            <div className="grid gap-1">
              <h2 id="postgame-team" className="text-lg font-bold">
                {t("postgame.team.which")}
              </h2>
              <p className="text-sm text-white/60">
                {final
                  ? t("postgame.team.lockedHint")
                  : session.interviewTeamId
                    ? t("postgame.team.chosenHint")
                    : t("postgame.team.autoHint")}
              </p>
            </div>
            <div role="group" aria-label={t("postgame.team.which")} className="grid grid-cols-2 gap-2">
              {[away, home].map((team) => {
                const on = team.id === interviewId;
                return (
                  <button
                    key={team.id}
                    type="button"
                    aria-pressed={on}
                    disabled={final}
                    onClick={() => !on && onInterviewTeam(team.id)}
                    className={cn(
                      "flex min-h-14 min-w-0 items-center gap-2.5 rounded-2xl px-3 text-left text-base font-semibold transition",
                      on
                        ? "bg-court-500/20 text-white ring-2 ring-court-400"
                        : "bg-white/[0.04] text-white/70 hover:bg-white/[0.08]",
                      final && !on && "opacity-40",
                    )}
                  >
                    <TeamTile team={team} size={28} />
                    <span className="min-w-0 flex-1 truncate">{team.name}</span>
                    {on &&
                      (final ? (
                        <Lock className="size-4 shrink-0" aria-hidden />
                      ) : (
                        <Check className="size-5 shrink-0 text-court-300" aria-hidden />
                      ))}
                  </button>
                );
              })}
            </div>
          </section>

          <GenerateCard
            players={ticked.length}
            teams={pressTeams}
            writing={writing}
            lastRun={runs[0]}
            notice={notice}
            quota={usage.questions}
            disabled={!configured}
            now={now}
            onGenerate={(force) => void generate(force)}
          />
        </>
      )}

      {ticked.length === 0 && status === "live" ? (
        <p className="rounded-[var(--radius-card)] bg-white/[0.03] px-4 py-4 text-base text-white/65">
          {t("postgame.players.empty")}
        </p>
      ) : (
        <section aria-labelledby="postgame-selected" className="grid grid-cols-1 gap-3">
          <h2 id="postgame-selected" className="px-1 text-lg font-bold">
            {t("postgame.players.title")}
          </h2>
          {selected}
        </section>
      )}

      {status === "live" && (
        <PlayerPicker
          teams={ordered}
          rosters={initial.rosters}
          ticked={ticked}
          live={live}
          pending={pending}
          waiting={ticked.filter((e) => !sets.some((s) => s.playerId === e.playerId)).length}
          onTick={onTick}
          onGoGenerate={() =>
            document.getElementById("postgame-generate")?.scrollIntoView({ behavior: "smooth", block: "center" })
          }
        />
      )}

      {translation}

      {status === "live" && (
        <section
          aria-labelledby="postgame-finish"
          className="grid grid-cols-1 gap-3 rounded-[var(--radius-card)] glass p-4 sm:p-5"
        >
          <div className="grid gap-1">
            <h2 id="postgame-finish" className="text-lg font-bold">
              {t("postgame.finish.title")}
            </h2>
            <p className="text-sm text-white/60">{t("postgame.finish.body")}</p>
          </div>
          <Button type="button" variant="secondary" size="lg" onClick={() => onDone(true)} className="w-full sm:w-fit">
            <CircleCheckBig className="size-5" />
            {t("postgame.finish.go")}
          </Button>
        </section>
      )}

      {notice_}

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

/** The interview is over: by her, or by itself after the final. She can open it again while the game is fresh. */
function DoneBanner({ by, canReopen, onReopen }: { by?: "user" | "auto"; canReopen: boolean; onReopen: () => void }) {
  const { t } = useI18n();
  return (
    <section
      aria-labelledby="postgame-done"
      className="grid grid-cols-1 gap-3 rounded-[var(--radius-card)] bg-gradient-to-br from-mint-400/15 via-ink-800/40 to-transparent p-4 ring-1 ring-mint-400/30 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <CircleCheckBig className="mt-0.5 size-6 shrink-0 text-mint-400" aria-hidden />
        <div className="grid gap-1">
          <h2 id="postgame-done" className="text-lg font-bold">
            {t("postgame.done.title")}
          </h2>
          <p className="text-sm text-white/65">{by === "auto" ? t("postgame.done.auto") : t("postgame.done.user")}</p>
        </div>
      </div>
      {canReopen && (
        <Button type="button" variant="ghost" onClick={onReopen} className="w-fit">
          <RotateCcw className="size-4" />
          {t("postgame.done.reopen")}
        </Button>
      )}
    </section>
  );
}
