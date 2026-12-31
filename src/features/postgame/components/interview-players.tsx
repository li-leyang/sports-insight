"use client";

import { ArrowDown, LoaderCircle, Mic, Plus, Repeat2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import type { RosterPlayer } from "../page-data";
import type { PrPick } from "../picks";
import type { LiveView, QuestionSetView } from "../types";
import { momentLabel, rosterName, scoreLabel } from "./labels";
import { Headshot, TeamTile, type TeamInfo } from "./player-bits";

/**
 * 本场采访球员: the player PR assigned (one on each team in a close game), at the top of the workspace, with his
 * headshot, his team, the score and the moment, how his questions stand, and a tap to change or drop him.
 */
export function InterviewPlayers({
  picks,
  teams,
  player,
  live,
  sets,
  writing,
  addable,
  notClose,
  readOnly,
  onChange,
  onDrop,
  onAdd,
  onSee,
}: {
  /** The interviewed team's first. */
  picks: PrPick[];
  teams: TeamInfo[];
  player: (id: string) => RosterPlayer;
  live?: LiveView;
  sets: QuestionSetView[];
  /** The picks whose questions are being written. */
  writing: Set<string>;
  /** In a close game with one pick: the other team, for PR's second. */
  addable?: TeamInfo;
  /** Two picks, the game no longer close: she may drop one. */
  notClose: boolean;
  readOnly?: boolean;
  onChange: (teamId: string) => void;
  onDrop: (playerId: string) => void;
  onAdd: (teamId: string) => void;
  onSee: (playerId: string) => void;
}) {
  const { t, locale } = useI18n();
  const now = live && live.state !== "pre" ? live : undefined;
  const moment = now && momentLabel(now, locale);
  const score =
    now &&
    scoreLabel({
      home: { abbreviation: now.home.abbreviation, score: now.home.score },
      away: { abbreviation: now.away.abbreviation, score: now.away.score },
    });

  return (
    <section
      id="postgame-interview"
      aria-labelledby="postgame-interview-title"
      className="grid scroll-mt-48 grid-cols-1 gap-3 rounded-[var(--radius-card)] bg-gradient-to-br from-court-500/20 via-ink-800/50 to-transparent p-4 ring-1 ring-court-400/40 sm:p-5"
    >
      <h2 id="postgame-interview-title" className="flex items-center gap-2 text-lg font-bold">
        <Mic className="size-5 text-court-300" aria-hidden />
        {t("postgame.interview.title")}
      </h2>
      {notClose && !readOnly && (
        <p className="-mt-1 text-sm font-semibold text-amber-300">{t("postgame.interview.notClose")}</p>
      )}
      <div className={cn("grid grid-cols-1 gap-3", (picks.length > 1 || addable) && "sm:grid-cols-2")}>
        {picks.map((pick) => {
          const p = player(pick.playerId);
          const name = rosterName(p, locale);
          const team = teams.find((x) => x.id === pick.teamId);
          const newest = sets
            .filter((s) => s.playerId === pick.playerId)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
          return (
            <article
              key={pick.playerId}
              aria-label={name}
              className="grid grid-cols-1 content-start gap-2.5 rounded-2xl bg-ink-950/40 p-3 ring-2 ring-court-400/70 sm:p-4"
            >
              <div className="flex items-center gap-3">
                <Headshot player={p} size={56} />
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <h3 className="truncate text-xl leading-tight font-bold">{name}</h3>
                  {team && (
                    <p className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-white/70">
                      <TeamTile team={team} size={16} />
                      <span className="truncate">{team.name}</span>
                    </p>
                  )}
                </div>
              </div>
              {now && (
                <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="text-base font-bold tabular">{score}</span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-sm font-semibold text-white/80 tabular">
                    {moment}
                  </span>
                </p>
              )}
              <div className="flex flex-wrap items-center gap-x-2">
                <p className="min-w-0 flex-1 text-sm text-white/60">
                  {writing.has(pick.playerId) ? (
                    <span className="flex items-center gap-2 text-court-300">
                      <LoaderCircle className="size-4 animate-spin" aria-hidden />
                      {t("postgame.interview.writing")}
                    </span>
                  ) : newest ? (
                    t("postgame.interview.ready", { moment: momentLabel(newest.snapshot, locale) })
                  ) : (
                    t("postgame.interview.noQuestions")
                  )}
                </p>
                {newest && (
                  <Button type="button" variant="ghost" onClick={() => onSee(pick.playerId)} className="w-fit">
                    <ArrowDown className="size-4" />
                    {t("postgame.interview.see")}
                  </Button>
                )}
              </div>
              {!readOnly && (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => onChange(pick.teamId)}
                    aria-label={t("postgame.interview.changeLabel", { team: team?.name ?? "" })}
                  >
                    <Repeat2 className="size-4" />
                    {t("postgame.interview.change")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => onDrop(pick.playerId)}
                    aria-label={t("postgame.interview.dropLabel", { player: name })}
                  >
                    <X className="size-4" />
                    {t("postgame.interview.drop")}
                  </Button>
                </div>
              )}
            </article>
          );
        })}
        {addable && !readOnly && (
          <button
            type="button"
            onClick={() => onAdd(addable.id)}
            className="flex min-h-24 items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-white/15 px-4 text-base font-semibold text-white/70 transition hover:border-court-400/60 hover:text-white"
          >
            <Plus className="size-5 shrink-0" aria-hidden />
            <TeamTile team={addable} size={20} />
            {t("postgame.interview.addOther", { team: addable.name })}
          </button>
        )}
      </div>
    </section>
  );
}
