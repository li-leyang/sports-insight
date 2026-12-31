"use client";

import { Check, Copy, Hourglass, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { SHORTLIST_MAX } from "../inputs";
import type { RosterPlayer } from "../page-data";
import { prRequestText } from "../summary";
import type { SessionView, ShortlistEntry } from "../types";
import { rosterName } from "./labels";
import { Headshot, TeamTile, type TeamInfo } from "./player-bits";

/** The interview's steps: pick players, send them to PR, PR confirms, the interview. */
export type Step = "pick" | "send" | "waiting" | "interview";
const STEPS: Step[] = ["pick", "send", "waiting", "interview"];

/** A step she reopened, and for PR's pick the team to change it on. */
export interface OpenStep {
  step: Step;
  teamId?: string;
}

/**
 * Where she is: nobody ticked yet, the list to send (or send again, changed), waiting for PR, or PR confirmed
 * (the interview).
 */
export function currentStep(ticked: ShortlistEntry[], session: SessionView): Step {
  if (session.picks.length) return "interview";
  if (!ticked.length) return "pick";
  const sent = session.prSent?.players;
  const same = sent && sent.length === ticked.length && ticked.every((e) => sent.includes(e.playerId));
  return same ? "waiting" : "send";
}

/**
 * The stepper at the top of the workspace (1 选球员, 2 发给 PR, 3 PR 确认, 4 采访) and the step at hand, with its
 * one main action. Each step can be opened again at any time: change the players, send the list again, change or
 * clear PR's pick.
 */
export function InterviewSteps({
  teams,
  ticked,
  player,
  session,
  abbreviations,
  two,
  open,
  onOpen,
  onSent,
  onPrPick,
  onClear,
}: {
  /** The interviewed team first. */
  teams: TeamInfo[];
  ticked: ShortlistEntry[];
  player: (id: string) => RosterPlayer;
  session: SessionView;
  /** The game as PR reads it: "GS", "PHX". */
  abbreviations: { away: string; home: string };
  /** A close game: PR can pick one on each team. */
  two: boolean;
  open?: OpenStep;
  onOpen: (open: OpenStep | undefined) => void;
  onSent: () => void;
  onPrPick: (pick: { teamId: string; playerId: string }) => void;
  onClear: () => void;
}) {
  const { t, locale } = useI18n();
  const current = currentStep(ticked, session);
  const shown = open?.step ?? current;
  const reopened = shown !== current;
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const text = prRequestText(
    abbreviations,
    teams.map((team) => ({
      abbreviation: team.abbreviation,
      players: ticked.filter((e) => e.teamId === team.id).map((e) => player(e.playerId).name),
    })),
  );
  const send = () =>
    void navigator.clipboard
      .writeText(text)
      .catch(() => undefined)
      .then(() => {
        setCopied(true);
        onSent();
        if (reopened) onOpen(undefined);
      });
  const picked = new Set(session.picks.map((p) => p.playerId));
  const enabled = (step: Step) =>
    step === "pick" || (step === "interview" ? session.picks.length > 0 : ticked.length > 0);

  const choices = (
    <div className="grid grid-cols-1 gap-3">
      {teams
        .filter((team) => ticked.some((e) => e.teamId === team.id) && (!open?.teamId || open.teamId === team.id))
        .map((team) => (
          <div key={team.id} role="group" aria-label={team.name} className="grid grid-cols-1 gap-1.5">
            <p className="flex items-center gap-2 text-sm font-semibold text-white/70">
              <TeamTile team={team} size={20} />
              {team.name}
            </p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              {ticked
                .filter((e) => e.teamId === team.id)
                .map((e) => {
                  const p = player(e.playerId);
                  const on = picked.has(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        if (!on) onPrPick({ teamId: team.id, playerId: p.id });
                        onOpen(undefined);
                      }}
                      className={cn(
                        "flex min-h-14 min-w-0 items-center gap-2.5 rounded-2xl px-3 text-left text-base font-semibold transition",
                        on
                          ? "bg-court-500/20 text-white ring-2 ring-court-400"
                          : "bg-white/[0.05] text-white/85 ring-1 ring-white/10 hover:bg-white/[0.09]",
                      )}
                    >
                      <Headshot player={p} size={36} />
                      <span className="min-w-0 flex-1 truncate">{rosterName(p, locale)}</span>
                      {on && <Check className="size-5 shrink-0 text-court-300" aria-hidden />}
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
    </div>
  );

  return (
    <section
      aria-labelledby="postgame-steps"
      className="grid grid-cols-1 gap-4 rounded-[var(--radius-card)] glass p-4 sm:p-5"
    >
      <h2 id="postgame-steps" className="sr-only">
        {t("postgame.steps.label")}
      </h2>
      <ol className="grid grid-cols-4 gap-1.5" aria-label={t("postgame.steps.label")}>
        {STEPS.map((step, i) => {
          const done = STEPS.indexOf(current) > i;
          const now = step === current;
          const label = t(`postgame.steps.step.${step}`);
          return (
            <li key={step} aria-current={now ? "step" : undefined} className="min-w-0">
              <button
                type="button"
                disabled={!enabled(step)}
                aria-pressed={shown === step}
                aria-label={t("postgame.steps.reopen", { n: i + 1, step: label })}
                onClick={() => onOpen(step === current ? undefined : { step })}
                className={cn(
                  "grid h-full min-h-16 w-full content-start justify-items-center gap-1 rounded-2xl px-1 py-2 text-center transition disabled:opacity-40",
                  shown === step ? "bg-white/[0.08] ring-1 ring-white/15" : "hover:bg-white/[0.05]",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "grid size-7 place-items-center rounded-full text-sm font-bold tabular",
                    now
                      ? "bg-court-500 text-ink-950"
                      : done
                        ? "bg-mint-400/20 text-mint-400"
                        : "bg-white/10 text-white/55",
                  )}
                >
                  {done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                </span>
                <span
                  className={cn(
                    "text-sm leading-tight font-semibold",
                    now ? "text-white" : done ? "text-mint-400" : "text-white/55",
                  )}
                >
                  {label}
                </span>
                {step === "pick" && (
                  <span className="text-xs leading-tight text-white/45">
                    {t("postgame.steps.perTeam", { max: SHORTLIST_MAX })}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>

      {shown === "pick" && (
        <>
          <p className="text-base text-white/70">
            {reopened ? t("postgame.steps.pickAgain") : t("postgame.steps.pickBody", { max: SHORTLIST_MAX })}
          </p>
          {reopened && (
            <Button type="button" size="lg" onClick={() => onOpen(undefined)} className="w-full sm:w-fit">
              <Check className="size-5" />
              {t("postgame.steps.done")}
            </Button>
          )}
        </>
      )}

      {shown === "send" && (
        <>
          <p className="text-base text-white/70">
            {reopened
              ? t("postgame.steps.resendBody")
              : session.prSent
                ? t("postgame.steps.changed")
                : t("postgame.steps.sendBody")}
          </p>
          <pre
            aria-label={t("postgame.steps.preview")}
            className="rounded-2xl bg-black/25 px-4 py-3 font-sans text-sm leading-relaxed whitespace-pre-wrap text-white/80"
            lang="en"
          >
            {text}
          </pre>
          <Button type="button" size="lg" onClick={send} className="w-full sm:w-fit">
            <Send className="size-5" />
            {t("postgame.steps.send")}
          </Button>
        </>
      )}

      {shown === "waiting" && (
        <>
          {session.picks.length ? (
            <p className="text-base text-white/70">{t("postgame.steps.changeBody")}</p>
          ) : (
            <>
              <p
                role="status"
                className="flex items-center gap-2 rounded-2xl bg-amber-300/10 px-4 py-3 text-base font-semibold text-amber-300"
              >
                <Hourglass className="size-5 shrink-0" aria-hidden />
                {t("postgame.steps.waiting")}
              </p>
              {copied && (
                <p aria-live="polite" className="flex items-center gap-2 text-sm font-semibold text-mint-400">
                  <Check className="size-4 shrink-0" aria-hidden />
                  {t("postgame.steps.copiedHint")}
                </p>
              )}
              <p className="text-base text-white/70">{t("postgame.steps.whoBody")}</p>
            </>
          )}
          {two && <p className="text-sm font-semibold text-court-300">{t("postgame.steps.twoBody")}</p>}
          {choices}
          <div className="flex flex-wrap gap-2">
            {!session.picks.length && (
              <Button type="button" variant="ghost" onClick={send} className="w-fit">
                {copied ? <Check className="size-4 text-mint-400" /> : <Copy className="size-4" />}
                {copied ? t("postgame.copied") : t("postgame.steps.copyAgain")}
              </Button>
            )}
            {session.picks.length > 0 && (
              <>
                <Button type="button" variant="ghost" onClick={() => onOpen(undefined)} className="w-fit">
                  {t("postgame.steps.done")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    onClear();
                    onOpen(undefined);
                  }}
                  className="w-fit text-rose-300"
                >
                  {t("postgame.steps.clear")}
                </Button>
              </>
            )}
          </div>
        </>
      )}

      {shown === "interview" && <p className="text-base text-white/70">{t("postgame.steps.interviewBody")}</p>}
    </section>
  );
}
