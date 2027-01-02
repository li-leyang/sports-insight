"use client";

import { CalendarClock, Check, CircleCheckBig, ClipboardList, Lock, RotateCcw, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { LiveAlerts } from "@/features/milestones/components/live-alerts";
import { useOffline } from "@/features/pwa/offline-status";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { doneAction, interviewTeamAction, pickAction, prPickAction, prSentAction, shortlistAction } from "../actions";
import type { PostgameData, RosterPlayer } from "../page-data";
import { isClose } from "../checkpoints";
import { orderedPicks, withoutPick, withPick } from "../picks";
import { interviewStatus, interviewTeam, teamsToPrepare } from "../status";
import type { NoteView, PickedQuestionView, PostgameError, RunView, SessionView } from "../types";
import { type GenerateNotice, GenerateCard } from "./generate-card";
import { InterviewPlayers } from "./interview-players";
import { currentStep, InterviewSteps, type OpenStep } from "./interview-steps";
import { InterviewSummary } from "./interview-summary";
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
 * sideline notes and the game; once PR has confirmed, the players she interviews (本场采访球员); the steps (pick
 * players, send them to PR, PR confirms, the interview), each open again at any time; the rosters to tick from;
 * the team she interviews (hers to change until the final); the one button that writes questions for everyone she
 * ticked; those players with their questions (PR's picks first, set apart) and each team's own; her summary, the
 * answer's translation, and finishing the interview. Once done it is read-only, with the translation still at hand.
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
  const { live, mode, sets, runs, failed, session, setSession, usage, setUsage, milestones, check, started } =
    usePostgame(gameId, initial);
  const [ticked, setTicked] = useState(initial.shortlist);
  const [notes, setNotes] = useState<NoteView[]>(initial.notes);
  const [picked, setPicked] = useState<PickedQuestionView[]>(initial.picked);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<GenerateNotice>();
  const [problem, setProblem] = useState<PostgameError | "full">();
  // A step she opened again (else the one at hand), and the run writing PR's new pick's questions.
  const [open, setOpen] = useState<OpenStep>();
  const [pickRun, setPickRun] = useState<{ runId: string; playerIds: string[] }>();
  const [, startTransition] = useTransition();
  const router = useRouter();
  // Offline (or a copy kept for offline): her questions and picks show as saved; anything that writes waits.
  const { offline } = useOffline();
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
  // PR can pick one on each team in a close game; a game no longer close keeps its two, for her to drop one.
  const two = clock ? isClose(clock) : false;
  const picks = orderedPicks(session.picks, interviewId);
  const pickWriting = new Set(
    pickRun && (runs.find((r) => r.id === pickRun.runId)?.status ?? "running") === "running" ? pickRun.playerIds : [],
  );
  const pickedTeams = new Set(picks.map((p) => p.teamId));
  const addable =
    two && picks.length === 1
      ? ordered.find((team) => !pickedTeams.has(team.id) && ticked.some((e) => e.teamId === team.id))
      : undefined;
  const waiting = ticked.filter((e) => !sets.some((s) => s.playerId === e.playerId)).length;

  // The questions she picked, saved: the checkboxes of the sets on screen, and her summary.
  const pickedSet = useMemo(() => new Set(picked.map((q) => `${q.setId}:${q.index}`)), [picked]);
  const setById = useMemo(() => new Map(sets.map((s) => [s.id, s])), [sets]);
  function onPick(setId: string, index: number, on: boolean) {
    if (offline) return;
    setProblem(undefined);
    const before = picked;
    const set = setById.get(setId);
    const q = set?.questions[index];
    // At once on the page; the server's list follows.
    setPicked((old) =>
      on
        ? set && q
          ? [
              ...old,
              {
                id: `new:${setId}:${index}`,
                setId,
                index,
                scenario: set.scenario,
                teamId: set.teamId,
                ...(set.playerId && { playerId: set.playerId }),
                question: q.question,
                intent: q.intent,
                checkpoint: set.checkpoint,
                snapshot: set.snapshot,
                pickedAt: new Date().toISOString(),
              },
            ]
          : old
        : old.filter((x) => !(x.setId === setId && x.index === index)),
    );
    startTransition(async () => {
      const result = await pickAction({ gameId, setId, index, on });
      if (result.ok) setPicked(result.value);
      else {
        setPicked(before);
        setProblem(result.error === "not_ready" ? "not_ready" : "api");
      }
    });
  }
  const toggle = (key: string) => {
    const [setId, i] = key.split(":");
    onPick(setId, Number(i), !pickedSet.has(key));
  };
  const step = currentStep(ticked, session);
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  function openStep(next: OpenStep | undefined) {
    setOpen(next);
    if (next?.step === "pick") requestAnimationFrame(() => scrollTo("postgame-picker"));
    else if (next) requestAnimationFrame(() => scrollTo("postgame-steps"));
  }

  function onTick(teamId: string, playerId: string, on: boolean) {
    if (offline) return;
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
      if (!on && session.picks.some((p) => p.playerId === playerId)) onDropPick(playerId);
    });
  }

  function changeSession(
    next: Partial<SessionView>,
    save: () => Promise<{ ok: true; value: SessionView } | { ok: false; error: string }>,
    then?: () => void,
  ) {
    if (offline) return;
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

  function onPrPick(pick: { teamId: string; playerId: string }) {
    // PR's pick is who she interviews: his team becomes the interviewed one, and his questions are written at once
    // (a run of her own, unless they are already written at this very moment).
    changeSession(
      { picks: withPick(session.picks, { ...pick, at: new Date().toISOString() }, two), interviewTeamId: pick.teamId },
      () => prPickAction({ gameId, set: pick, two }),
      () => void generate(false, [pick.playerId]),
    );
    requestAnimationFrame(() => scrollTo("postgame-interview"));
  }

  function onDropPick(playerId: string) {
    const picksLeft = withoutPick(session.picks, playerId);
    changeSession(
      {
        picks: picksLeft,
        ...(picksLeft.length &&
          !picksLeft.some((p) => p.teamId === session.interviewTeamId) && { interviewTeamId: picksLeft[0].teamId }),
      },
      () => prPickAction({ gameId, drop: playerId }),
    );
  }

  function onClearPicks() {
    changeSession({ picks: [] }, () => prPickAction({ gameId }));
  }

  function onSent() {
    changeSession({ prSent: { at: new Date().toISOString(), players: ticked.map((e) => e.playerId) } }, () =>
      prSentAction({ gameId, sent: true }),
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

  /** Her "Generate", or PR's new pick's questions only (`players`). */
  async function generate(force: boolean, players?: string[]) {
    if (offline) return;
    setProblem(undefined);
    setNotice(undefined);
    setSending(true);
    try {
      const res = await fetch(`/api/games/${gameId}/postgame/generate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ force, ...(players && { players }) }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        runId?: string;
        current?: boolean;
        error?: PostgameError;
        retryAt?: string;
        plan?: { playerIds: string[] };
      };
      if (body.current) {
        // PR's pick's questions are already this moment's: his card says when they were written.
        if (!players) setNotice({ code: "current" });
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
      if (players) setPickRun({ runId: body.runId, playerIds: body.plan?.playerIds ?? players });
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
      defaultSpeaker={picks[0]?.playerId}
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
      interviewIds={picks.map((p) => p.playerId)}
      picked={pickedSet}
      onToggle={toggle}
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
      {/* Offline, nothing can be read: no alerts, rather than one loading for good (those read before stay). */}
      {(milestones || !offline) && <LiveAlerts milestones={milestones} liveAt={live?.fetchedAt} />}

      {!configured && (
        <p role="alert" className="rounded-2xl bg-amber-300/10 px-4 py-3 text-sm text-amber-300">
          {t("postgame.notConfigured")}
        </p>
      )}
      {offline && (
        <p role="note" className="rounded-2xl bg-gold-400/10 px-4 py-3 text-sm text-gold-400">
          {t("offline.postgameNote")}
        </p>
      )}
      {problem && (
        <p role="alert" className="rounded-2xl bg-rose-400/10 px-4 py-3 text-sm text-rose-400">
          {problem === "full" ? t("postgame.picker.full", { max: 3 }) : t(`postgame.errors.${problem}`, { time: "" })}
        </p>
      )}

      {picks.length > 0 && (
        <InterviewPlayers
          picks={picks}
          teams={[away, home]}
          player={player}
          live={live}
          sets={sets}
          writing={pickWriting}
          addable={addable}
          notClose={picks.length > 1 && !two}
          readOnly={status === "done"}
          onChange={(teamId) => openStep({ step: "waiting", teamId })}
          onDrop={onDropPick}
          onAdd={(teamId) => openStep({ step: "waiting", teamId })}
          onSee={(playerId) => scrollTo(`postgame-player-${playerId}`)}
        />
      )}

      {status === "live" && (
        <>
          <InterviewSteps
            teams={ordered}
            ticked={ticked}
            player={player}
            session={session}
            abbreviations={abbr}
            two={two}
            open={open}
            onOpen={openStep}
            onSent={onSent}
            onPrPick={onPrPick}
            onClear={onClearPicks}
          />

          <PlayerPicker
            teams={ordered}
            rosters={initial.rosters}
            ticked={ticked}
            live={live}
            pending={pending}
            collapsed={(step === "waiting" || step === "interview") && open?.step !== "pick"}
            next={
              step === "send" && open?.step !== "pick"
                ? t("postgame.picker.goSend", { n: ticked.length })
                : open?.step === "pick"
                  ? t("postgame.steps.done")
                  : waiting
                    ? t("postgame.picker.goGenerate", { n: waiting })
                    : undefined
            }
            onTick={onTick}
            onNext={() => {
              if (open?.step === "pick") openStep(undefined);
              requestAnimationFrame(() =>
                scrollTo(step === "send" || open?.step === "pick" ? "postgame-steps" : "postgame-generate"),
              );
            }}
            onExpand={() => openStep({ step: "pick" })}
          />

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
                    disabled={final || offline}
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
            disabled={!configured || offline}
            quiet={step === "pick" || step === "send"}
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

      {(status === "live" || picked.length > 0) && (
        <InterviewSummary
          title={`${away.name} @ ${home.name}`}
          teams={ordered}
          picked={picked}
          ticked={ticked}
          player={player}
          confirmedIds={picks.map((p) => p.playerId)}
          readOnly={status === "done"}
          onRemove={(q) => onPick(q.setId, q.index, false)}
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
          <Button
            type="button"
            variant="secondary"
            size="lg"
            disabled={offline}
            onClick={() => onDone(true)}
            className="w-full sm:w-fit"
          >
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
            onClick={() => scrollTo("postgame-summary")}
            className="flex h-11 items-center gap-1.5 rounded-full bg-ink-950 px-4 text-sm font-semibold text-white transition active:scale-95"
          >
            <ClipboardList className="size-4" />
            {t("postgame.picked.see")}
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
