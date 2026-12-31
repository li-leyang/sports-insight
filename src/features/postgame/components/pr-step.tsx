"use client";

import { ArrowDown, BadgeCheck, Check, Copy, Hourglass, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import type { RosterPlayer } from "../page-data";
import { prRequestText } from "../summary";
import type { SessionView, ShortlistEntry } from "../types";
import { rosterName } from "./labels";
import { Headshot, TeamTile, type TeamInfo } from "./player-bits";

/** Where the PR step stands, for the page's one main action. */
export type PrStage = "pick" | "send" | "waiting" | "confirmed";

/** The PR step's stage: nobody ticked, the list to send (or send again, changed), waiting for PR, PR answered. */
export function prStage(ticked: ShortlistEntry[], session: SessionView): PrStage {
  if (session.confirmed) return "confirmed";
  if (!ticked.length) return "pick";
  const sent = session.prSent?.players;
  const same = sent && sent.length === ticked.length && ticked.every((e) => sent.includes(e.playerId));
  return same ? "waiting" : "send";
}

/**
 * The step with PR, between ticking players and the interview: send PR her players (the list is copied, for her
 * to paste into her message), wait for the answer, then mark the one PR picked, on either team, changeable at
 * any time (the page puts him and his team first).
 */
export function PrStep({
  teams,
  ticked,
  player,
  session,
  abbreviations,
  onGoPick,
  onSent,
  onPrPick,
}: {
  /** The interviewed team first. */
  teams: TeamInfo[];
  ticked: ShortlistEntry[];
  player: (id: string) => RosterPlayer;
  session: SessionView;
  /** The game as PR reads it: "GS", "PHX". */
  abbreviations: { away: string; home: string };
  onGoPick: () => void;
  onSent: () => void;
  onPrPick: (pick: { teamId: string; playerId: string }) => void;
}) {
  const { t, locale } = useI18n();
  const stage = prStage(ticked, session);
  const [changing, setChanging] = useState(false);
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
      });
  const confirmed = session.confirmed;
  const changedSince = stage === "send" && session.prSent !== undefined;

  const choices = (
    <div className="grid grid-cols-1 gap-3">
      {teams
        .filter((team) => ticked.some((e) => e.teamId === team.id))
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
                  const on = confirmed?.playerId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        if (!on) onPrPick({ teamId: team.id, playerId: p.id });
                        setChanging(false);
                      }}
                      className={cn(
                        "flex min-h-14 min-w-0 items-center gap-2.5 rounded-2xl px-3 text-left text-base font-semibold transition",
                        on
                          ? "bg-mint-400/15 text-white ring-2 ring-mint-400"
                          : "bg-white/[0.05] text-white/85 ring-1 ring-white/10 hover:bg-white/[0.09]",
                      )}
                    >
                      <Headshot player={p} size={36} />
                      <span className="min-w-0 flex-1 truncate">{rosterName(p, locale)}</span>
                      {on && <BadgeCheck className="size-5 shrink-0 text-mint-400" aria-hidden />}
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
      aria-labelledby="postgame-pr"
      className={cn(
        "grid grid-cols-1 gap-3 rounded-[var(--radius-card)] p-4 sm:p-5",
        stage === "confirmed" ? "bg-mint-400/[0.06] ring-1 ring-mint-400/30" : "glass",
      )}
    >
      <div className="grid gap-1">
        <h2 id="postgame-pr" className="scroll-mt-48 text-lg font-bold">
          {t("postgame.prStep.title")}
        </h2>
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm" aria-label={t("postgame.prStep.steps")}>
          {(["pick", "send", "waiting"] as const).map((step, i) => {
            const done = ["pick", "send", "waiting", "confirmed"].indexOf(stage) > i;
            const now = stage === step || (stage === "confirmed" && step === "waiting");
            return (
              <li
                key={step}
                aria-current={now && stage !== "confirmed" ? "step" : undefined}
                className={cn(
                  "flex items-center gap-1",
                  now && stage !== "confirmed" ? "font-semibold text-white" : done ? "text-mint-400" : "text-white/40",
                )}
              >
                {i > 0 && <span className="text-white/25">·</span>}
                {done && <Check className="size-3.5" aria-hidden />}
                {t(`postgame.prStep.step.${step}`)}
              </li>
            );
          })}
        </ol>
      </div>

      {stage === "pick" && (
        <>
          <p className="text-base text-white/70">{t("postgame.prStep.pickBody")}</p>
          <Button type="button" size="lg" onClick={onGoPick} className="w-full sm:w-fit">
            <ArrowDown className="size-5" />
            {t("postgame.prStep.goPick")}
          </Button>
        </>
      )}

      {stage === "send" && (
        <>
          <p className="text-base text-white/70">
            {changedSince ? t("postgame.prStep.changed") : t("postgame.prStep.sendBody")}
          </p>
          <pre
            aria-label={t("postgame.prStep.preview")}
            className="rounded-2xl bg-black/25 px-4 py-3 font-sans text-sm leading-relaxed whitespace-pre-wrap text-white/80"
            lang="en"
          >
            {text}
          </pre>
          <Button type="button" size="lg" onClick={send} className="w-full sm:w-fit">
            <Send className="size-5" />
            {t("postgame.prStep.send")}
          </Button>
        </>
      )}

      {stage === "waiting" && (
        <>
          <p
            role="status"
            className="flex items-center gap-2 rounded-2xl bg-amber-300/10 px-4 py-3 text-base font-semibold text-amber-300"
          >
            <Hourglass className="size-5 shrink-0" aria-hidden />
            {t("postgame.prStep.waiting")}
          </p>
          {copied && (
            <p aria-live="polite" className="flex items-center gap-2 text-sm font-semibold text-mint-400">
              <Check className="size-4 shrink-0" aria-hidden />
              {t("postgame.prStep.copiedHint")}
            </p>
          )}
          <p className="text-base text-white/70">{t("postgame.prStep.whoBody")}</p>
          {choices}
          <Button type="button" variant="ghost" onClick={send} className="w-fit">
            {copied ? <Check className="size-4 text-mint-400" /> : <Copy className="size-4" />}
            {copied ? t("postgame.copied") : t("postgame.prStep.copyAgain")}
          </Button>
        </>
      )}

      {stage === "confirmed" && confirmed && (
        <>
          <p className="flex items-center gap-2 text-base font-semibold text-mint-400">
            <BadgeCheck className="size-5 shrink-0" aria-hidden />
            {t("postgame.prStep.confirmed", {
              player: rosterName(player(confirmed.playerId), locale),
              team: teams.find((team) => team.id === confirmed.teamId)?.name ?? "",
            })}
          </p>
          {changing ? (
            choices
          ) : (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setChanging(true)}
              aria-expanded={false}
              className="w-full sm:w-fit"
            >
              {t("postgame.prStep.change")}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
