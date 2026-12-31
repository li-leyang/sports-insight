"use client";

import { LoaderCircle, Mic, UsersRound, X } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import type { RosterPlayer } from "../page-data";
import type { LiveView, QuestionSetView, ShortlistEntry } from "../types";
import { rosterName } from "./labels";
import { hasPlayed, Headshot, lineOf, standingOf, TeamTile, type TeamInfo } from "./player-bits";
import { SetCard } from "./set-card";

/** A scope's 2 kept sets, newest first. */
const setsOf = (sets: QuestionSetView[], match: (s: QuestionSetView) => boolean) =>
  sets.filter(match).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/**
 * Her ticked players with their questions: first PR's picks (本场采访, marked and set apart), then the others by
 * team (the one she interviews first; a player who hasn't played marked), then each team's own questions, for
 * whoever PR brings over. PR's picks are set in the steps (interview-steps.tsx).
 */
export function SelectedPlayers({
  teams,
  interviewTeamId,
  ticked,
  player,
  sets,
  live,
  interviewIds,
  picked,
  onToggle,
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
  /** PR's picks, the interviewed team's first. */
  interviewIds: string[];
  picked: Set<string>;
  onToggle: (key: string) => void;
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
  const card = (e: ShortlistEntry) => {
    const p = player(e.playerId);
    const name = rosterName(p, locale);
    const interview = interviewIds.includes(p.id);
    const team = teams.find((x) => x.id === e.teamId);
    // Ticked, but hasn't played (yet): kept, and marked.
    const benched = live !== undefined && live.state !== "pre" && !hasPlayed(live, p.id);
    return (
      <article
        key={p.id}
        id={`postgame-player-${p.id}`}
        aria-label={name}
        className={cn(
          "grid scroll-mt-48 grid-cols-1 gap-3 rounded-2xl p-3",
          interview ? "bg-court-500/[0.10] ring-2 ring-court-400/70" : "bg-white/[0.03]",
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
        {(interview || benched) && (
          <p className="flex flex-wrap items-center gap-2">
            {interview && (
              <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-court-500 px-3 text-sm font-semibold text-ink-950">
                <Mic className="size-4" aria-hidden />
                {t("postgame.interview.marker")}
              </span>
            )}
            {interview && team && (
              <span className="inline-flex h-7 items-center gap-1.5 text-sm font-semibold text-white/70">
                <TeamTile team={team} size={16} />
                {team.name}
              </span>
            )}
            {benched && (
              <span className="inline-flex h-7 items-center rounded-full bg-amber-300/15 px-3 text-sm font-semibold text-amber-300">
                {t("postgame.players.notPlayed")}
              </span>
            )}
          </p>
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
  };
  const interviewing = interviewIds.flatMap((id) => ticked.filter((e) => e.playerId === id));

  return (
    <div className="grid grid-cols-1 gap-4">
      {interviewing.length > 0 && (
        <section
          aria-label={t("postgame.interview.marker")}
          className={cn("grid grid-cols-1 gap-4", interviewing.length > 1 && "lg:grid-cols-2")}
        >
          {interviewing.map((e) => card(e))}
        </section>
      )}
      {teams.map((team) => {
        const mine = ticked
          .filter((e) => e.teamId === team.id && !interviewIds.includes(e.playerId))
          .sort((a, b) => a.slot - b.slot);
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

            {mine.map((e) => card(e))}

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
