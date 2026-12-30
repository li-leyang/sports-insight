"use client";

import { BadgeCheck, LoaderCircle, UsersRound, X } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import type { RosterPlayer } from "../page-data";
import type { LiveView, QuestionSetView, ShortlistEntry } from "../types";
import { rosterName } from "./labels";
import { Headshot, lineOf, standingOf, TeamTile, type TeamInfo } from "./player-bits";
import { SetCard } from "./set-card";

/** A scope's 2 kept sets, newest first. */
const setsOf = (sets: QuestionSetView[], match: (s: QuestionSetView) => boolean) =>
  sets.filter(match).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/**
 * Her ticked players with their questions, grouped by team (the one she interviews first, PR's pick first in
 * it), then each team's own questions, for whoever PR brings over.
 */
export function SelectedPlayers({
  teams,
  interviewTeamId,
  ticked,
  player,
  sets,
  live,
  confirmedId,
  picked,
  onToggle,
  onPrPick,
  onRemove,
  writing,
  readOnly,
}: {
  /** The teams to show, the interviewed one first. */
  teams: TeamInfo[];
  interviewTeamId?: string;
  ticked: ShortlistEntry[];
  player: (id: string) => RosterPlayer;
  sets: QuestionSetView[];
  live?: LiveView;
  confirmedId?: string;
  picked: Set<string>;
  onToggle: (key: string) => void;
  onPrPick: (pick: { teamId: string; playerId: string } | null) => void;
  onRemove: (playerId: string) => void;
  /** A run is writing: empty sets say so. */
  writing: boolean;
  readOnly?: boolean;
}) {
  const { t, locale } = useI18n();
  const emptyText = writing ? (
    <span className="flex items-center gap-2">
      <LoaderCircle className="size-4 animate-spin" aria-hidden />
      {t("postgame.sets.writing")}
    </span>
  ) : (
    t("postgame.sets.none")
  );
  return (
    <div className="grid grid-cols-1 gap-4">
      {teams.map((team) => {
        const mine = ticked
          .filter((e) => e.teamId === team.id)
          .sort((a, b) => Number(b.playerId === confirmedId) - Number(a.playerId === confirmedId) || a.slot - b.slot);
        const teamSets = setsOf(sets, (s) => s.scenario === "team" && s.teamId === team.id);
        const standing = standingOf(live, team.id, t);
        return (
          <section
            key={team.id}
            aria-label={team.name}
            className="grid grid-cols-1 content-start gap-4 rounded-[var(--radius-card)] glass p-4 sm:p-5"
          >
            <header className="flex items-center gap-3">
              <TeamTile team={team} />
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-lg font-bold">{team.name}</h3>
                {standing && <p className="text-sm text-white/55">{standing}</p>}
              </div>
              {team.id === interviewTeamId && (
                <span className="shrink-0 rounded-full bg-court-500/15 px-2.5 py-1 text-xs font-semibold text-court-300">
                  {t("postgame.team.interviewing")}
                </span>
              )}
            </header>

            {mine.map((e) => {
              const p = player(e.playerId);
              const name = rosterName(p, locale);
              const pr = confirmedId === p.id;
              return (
                <article
                  key={p.id}
                  aria-label={name}
                  className={cn(
                    "grid grid-cols-1 gap-3 rounded-2xl p-3",
                    pr ? "bg-mint-400/[0.08] ring-1 ring-mint-400/40" : "bg-white/[0.03]",
                  )}
                >
                  <div className="flex items-center gap-3">
                    <Headshot player={p} size={52} />
                    <div className="grid min-w-0 flex-1">
                      <h4 className="truncate text-lg leading-tight font-bold">{name}</h4>
                      <p className="truncate text-sm text-white/55">
                        {lineOf(live, p.id, t) ?? (p.jersey ? `#${p.jersey}` : "")}
                      </p>
                    </div>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => onRemove(p.id)}
                        aria-label={t("postgame.players.remove", { player: name })}
                        className="grid size-11 shrink-0 place-items-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white"
                      >
                        <X className="size-5" />
                      </button>
                    )}
                  </div>
                  {readOnly ? (
                    pr && (
                      <p className="flex items-center gap-1.5 text-sm font-semibold text-mint-400">
                        <BadgeCheck className="size-4" aria-hidden />
                        {t("postgame.pr.badge")}
                      </p>
                    )
                  ) : (
                    <button
                      type="button"
                      aria-pressed={pr}
                      onClick={() => onPrPick(pr ? null : { teamId: team.id, playerId: p.id })}
                      className={cn(
                        "flex h-11 w-fit items-center gap-2 rounded-full px-4 text-sm font-semibold transition",
                        pr
                          ? "bg-mint-400 text-ink-950"
                          : "bg-white/[0.06] text-white/75 ring-1 ring-white/10 hover:bg-white/10",
                      )}
                    >
                      <BadgeCheck className="size-4" aria-hidden />
                      {pr ? t("postgame.pr.badge") : t("postgame.pr.set")}
                    </button>
                  )}
                  <SetCard
                    sets={setsOf(sets, (s) => s.playerId === p.id)}
                    live={live}
                    picked={picked}
                    onToggle={onToggle}
                    empty={emptyText}
                  />
                </article>
              );
            })}

            <div className="grid grid-cols-1 gap-2 rounded-2xl bg-white/[0.03] p-3">
              <div className="flex items-center gap-3">
                <span className="grid size-[52px] shrink-0 place-items-center rounded-full bg-white/10">
                  <UsersRound className="size-6 text-white/70" aria-hidden />
                </span>
                <div className="grid min-w-0 flex-1">
                  <h4 className="text-lg leading-tight font-bold">{t("postgame.team.questions")}</h4>
                  <p className="text-sm text-white/55">{t("postgame.team.questionsHint")}</p>
                </div>
              </div>
              <SetCard sets={teamSets} live={live} picked={picked} onToggle={onToggle} empty={emptyText} />
            </div>
          </section>
        );
      })}
    </div>
  );
}
