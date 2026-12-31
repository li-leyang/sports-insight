"use client";

import { BadgeCheck, Check, ClipboardList, Copy, UsersRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import type { RosterPlayer } from "../page-data";
import { summarize, summaryText } from "../summary";
import type { PickedQuestionView, ShortlistEntry } from "../types";
import { momentLabel, rosterName, scoreLabel } from "./labels";
import { Headshot, TeamTile, type TeamInfo } from "./player-bits";

/**
 * 采访汇总: the questions she picked, by team (the interviewed one first) and player (PR's pick first), each in
 * English with its angle in Chinese and the moment and score it was written at, with one tap to copy it all as
 * clean text for PR or a producer. Picks are saved, and stay when their set is replaced.
 */
export function InterviewSummary({
  title,
  teams,
  picked,
  ticked,
  player,
  confirmedIds,
  readOnly,
  onRemove,
}: {
  /** "勇士 @ 太阳". */
  title: string;
  /** The interviewed team first. */
  teams: TeamInfo[];
  picked: PickedQuestionView[];
  ticked: ShortlistEntry[];
  player: (id: string) => RosterPlayer;
  confirmedIds: string[];
  readOnly?: boolean;
  onRemove: (q: PickedQuestionView) => void;
}) {
  const { t, locale } = useI18n();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const teamOf = (id: string) => teams.find((team) => team.id === id);
  const groups = summarize(picked, { teams: teams.map((team) => team.id), confirmedIds, ticked });
  const playerName = (id: string) => rosterName(player(id), locale);
  const text = summaryText(
    groups,
    {
      title: t("postgame.summary.textTitle", { game: title }),
      team: (id) => teamOf(id)?.name ?? id,
      player: playerName,
      prBadge: t("postgame.pr.badge"),
      teamQuestions: t("postgame.team.questions"),
      intent: t("postgame.summary.intent"),
    },
    locale,
    confirmedIds,
  );

  return (
    <section
      id="postgame-summary"
      aria-labelledby="postgame-summary-title"
      className="grid scroll-mt-48 grid-cols-1 gap-4 rounded-[var(--radius-card)] glass p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start gap-3">
        <div className="grid min-w-0 flex-1 gap-1">
          <h2 id="postgame-summary-title" className="flex items-center gap-2 text-lg font-bold">
            <ClipboardList className="size-5 text-court-300" aria-hidden />
            {t("postgame.summary.title")}
          </h2>
          <p className="text-sm text-white/60">
            {picked.length ? t("postgame.summary.count", { n: picked.length }) : t("postgame.summary.empty")}
          </p>
        </div>
        {picked.length > 0 && (
          <Button
            type="button"
            size="lg"
            onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}
            className="w-full sm:w-fit"
          >
            {copied ? <Check className="size-5" /> : <Copy className="size-5" />}
            <span aria-live="polite">{copied ? t("postgame.copied") : t("postgame.summary.copy")}</span>
          </Button>
        )}
      </div>

      {groups.map((group) => {
        const team = teamOf(group.teamId);
        return (
          <section key={group.teamId} aria-label={team?.name} className="grid grid-cols-1 gap-3">
            <h3 className="flex items-center gap-2 text-base font-bold">
              {team && <TeamTile team={team} size={24} />}
              {team?.name}
            </h3>
            {group.entries.map((entry) => {
              const p = entry.playerId ? player(entry.playerId) : undefined;
              const name = p ? rosterName(p, locale) : t("postgame.team.questions");
              return (
                <article
                  key={entry.playerId ?? "team"}
                  aria-label={name}
                  className="grid grid-cols-1 gap-2 rounded-2xl bg-white/[0.03] p-3"
                >
                  <div className="flex items-center gap-3">
                    {p ? (
                      <Headshot player={p} size={40} />
                    ) : (
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10">
                        <UsersRound className="size-5 text-white/70" aria-hidden />
                      </span>
                    )}
                    <h4 className="min-w-0 flex-1 truncate text-base font-bold">{name}</h4>
                    {p && confirmedIds.includes(p.id) && (
                      <span className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-mint-400 px-3 text-sm font-semibold text-ink-950">
                        <BadgeCheck className="size-4" aria-hidden />
                        {t("postgame.pr.badge")}
                      </span>
                    )}
                  </div>
                  <ol className="grid grid-cols-1 gap-1.5">
                    {entry.questions.map((q, i) => (
                      <li key={q.id} className="flex gap-2 rounded-xl bg-white/[0.04] py-2.5 pr-1 pl-3">
                        <span className="pt-0.5 text-sm font-semibold text-court-300 tabular">{i + 1}.</span>
                        <span className="grid min-w-0 flex-1 gap-1">
                          <span className="text-base leading-snug text-white" lang="en">
                            {q.question}
                          </span>
                          {q.intent && (
                            <span className="text-sm leading-snug text-white/55" lang="zh-CN">
                              {q.intent}
                            </span>
                          )}
                          <span className="text-xs text-white/45 tabular">
                            {[momentLabel(q.snapshot, locale), scoreLabel(q.snapshot)].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => onRemove(q)}
                            aria-label={t("postgame.summary.remove", { n: i + 1, player: name })}
                            className="grid size-11 shrink-0 place-items-center rounded-full text-white/45 transition hover:bg-white/10 hover:text-white"
                          >
                            <X className="size-5" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ol>
                </article>
              );
            })}
          </section>
        );
      })}
    </section>
  );
}
