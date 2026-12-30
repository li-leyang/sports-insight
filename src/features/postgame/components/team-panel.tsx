"use client";

import { BadgeCheck, LoaderCircle, Plus, RefreshCw, TriangleAlert, UsersRound, X } from "lucide-react";
import Image from "next/image";
import { Fragment, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { SHORTLIST_MAX } from "../inputs";
import type { RosterPlayer } from "../page-data";
import type { LiveView, QuestionSetView, RunView, ShortlistEntry } from "../types";
import { checkpointLabel, rosterName } from "./labels";
import { QuestionSet } from "./question-set";

export interface TeamInfo {
  id: string;
  name: string;
  abbreviation: string;
  logo?: string;
}

function Headshot({ player, size = 48 }: { player: RosterPlayer; size?: number }) {
  return player.headshot ? (
    <Image
      src={player.headshot}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-full bg-white/10 object-cover object-top"
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full bg-white/10 text-xs font-semibold text-white/60"
      style={{ width: size, height: size }}
    >
      {player.jersey ?? "?"}
    </span>
  );
}

/** "21 PTS · 8 REB · 2 AST" so far, or nothing before he plays. */
function lineOf(live: LiveView | undefined, id: string, t: ReturnType<typeof useI18n>["t"]): string | undefined {
  const l = live?.lines[id];
  return l && l.min > 0 ? t("postgame.shortlist.line", { pts: l.pts, reb: l.reb, ast: l.ast }) : undefined;
}

const RUN_ERRORS = ["provider_quota", "provider_busy", "not_configured"] as const;
const runError = (code?: string) => RUN_ERRORS.find((c) => c === code) ?? "api";

/** The newest set for a player (or the team's fallback), and the ones before it. */
function setsFor(sets: QuestionSetView[], teamId: string, playerId?: string) {
  return sets.filter((s) => s.teamId === teamId && (playerId ? s.playerId === playerId : s.scenario === "team"));
}

/** One set, with the earlier ones a tap away (every generation is kept). */
function SetWithHistory({
  list,
  picked,
  onToggle,
  title,
  empty,
}: {
  list: QuestionSetView[];
  picked: Set<string>;
  onToggle: (key: string) => void;
  title: ReactNode;
  empty: string;
}) {
  const { t, locale } = useI18n();
  const [shown, setShown] = useState<string>();
  const set = list.find((s) => s.id === shown) ?? list[0];
  return (
    <div className="grid grid-cols-1 gap-2">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">{title}</div>
        {list.length > 1 && (
          <div
            role="group"
            aria-label={t("postgame.sets.history")}
            className="scrollbar-none flex gap-1 overflow-x-auto"
          >
            {list.slice(0, 6).map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={s.id === set.id}
                onClick={() => setShown(s.id)}
                className={cn(
                  "h-7 shrink-0 rounded-full px-2.5 text-xs font-medium whitespace-nowrap transition",
                  s.id === set.id ? "bg-white text-ink-950" : "bg-white/[0.06] text-white/60 hover:bg-white/10",
                )}
              >
                {i === 0 ? t("postgame.sets.latest") : checkpointLabel(s.checkpoint, t, locale)}
              </button>
            ))}
          </div>
        )}
      </div>
      {set ? (
        <QuestionSet set={set} picked={picked} onToggle={onToggle} />
      ) : (
        <p className="rounded-2xl bg-white/[0.03] px-4 py-3 text-sm text-white/45">{empty}</p>
      )}
    </div>
  );
}

/**
 * One team: who she shortlists for PR (up to 3, picked from the roster with headshots), the question sets for each
 * of them and the team's fallback set, with where the latest run stands and her "Generate now".
 */
export function TeamPanel({
  team,
  roster,
  shortlist,
  sets,
  runs,
  live,
  picked,
  onToggle,
  onShortlist,
  onGenerate,
  canConfirm,
  confirmedId,
  onConfirm,
  standing,
  pending,
  generating,
}: {
  team: TeamInfo;
  roster: RosterPlayer[];
  shortlist: ShortlistEntry[];
  sets: QuestionSetView[];
  runs: RunView[];
  live?: LiveView;
  picked: Set<string>;
  onToggle: (key: string) => void;
  onShortlist: (playerId: string, on: boolean) => void;
  onGenerate: () => void;
  /** PR can assign one of these (the winner's, or either team's while it is undecided). */
  canConfirm: boolean;
  confirmedId?: string;
  onConfirm: (playerId: string) => void;
  /** "Won", "Leads by 4"… */
  standing?: string;
  /** Players whose shortlist change is saving. */
  pending: Set<string>;
  generating: boolean;
}) {
  const { t, locale } = useI18n();
  const [picking, setPicking] = useState(shortlist.length === 0);
  const listed = shortlist.filter((e) => e.teamId === team.id).sort((a, b) => a.slot - b.slot);
  const byId = new Map(roster.map((p) => [p.id, p]));
  const full = listed.length >= SHORTLIST_MAX;
  const lastRun = runs.find((r) => r.teamId === team.id);
  const running = generating || lastRun?.status === "running";
  // Who has played most first (by points so far), then the rest of the roster as ESPN lists it.
  const ordered = [...roster].sort((a, b) => (live?.lines[b.id]?.pts ?? -1) - (live?.lines[a.id]?.pts ?? -1));
  const name = (p: RosterPlayer) => rosterName(p, locale);

  return (
    <section
      aria-label={team.name}
      className="@container grid grid-cols-1 content-start gap-4 rounded-[var(--radius-card)] glass p-4 sm:p-5"
    >
      <header className="flex items-center gap-3">
        {team.logo && (
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-snow/90 p-1">
            <Image src={team.logo} alt="" width={32} height={32} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-lg font-bold">{team.name}</h3>
          {standing && <p className="text-xs text-white/55">{standing}</p>}
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={running}
          onClick={onGenerate}
          className="shrink-0"
          aria-label={t("postgame.sets.generateFor", { team: team.name })}
        >
          {running ? <LoaderCircle className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          {running ? t("postgame.sets.writing") : t("postgame.sets.generate")}
        </Button>
      </header>

      {lastRun?.status === "failed" && !running && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-2xl bg-amber-300/10 px-3 py-2.5 text-sm text-amber-300"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("postgame.sets.failed", {
            checkpoint: checkpointLabel(lastRun.checkpoint, t, locale),
            reason: t(`postgame.runError.${runError(lastRun.error)}`),
          })}
        </p>
      )}

      <div className="grid grid-cols-1 gap-2">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-semibold tracking-wide text-white/55 uppercase">
            {t("postgame.shortlist.title", { n: listed.length, max: SHORTLIST_MAX })}
          </h4>
          <button
            type="button"
            aria-expanded={picking}
            onClick={() => setPicking((v) => !v)}
            className="flex h-9 items-center gap-1 rounded-full px-3 text-sm font-medium text-court-300 transition hover:bg-white/[0.06]"
          >
            {picking ? <X className="size-4" /> : <Plus className="size-4" />}
            {picking ? t("postgame.shortlist.done") : t("postgame.shortlist.pick")}
          </button>
        </div>
        {listed.length === 0 && !picking && <p className="text-sm text-white/45">{t("postgame.shortlist.empty")}</p>}
        {listed.length > 0 && (
          <ul className="grid grid-cols-1 gap-2 @2xl:grid-cols-3">
            {listed.map((e) => {
              const p = byId.get(e.playerId) ?? { id: e.playerId, name: e.playerId };
              const confirmed = confirmedId === p.id;
              return (
                <li
                  key={p.id}
                  className={cn(
                    "flex min-h-16 items-center gap-3 rounded-2xl px-3 py-2",
                    confirmed ? "bg-mint-400/12 ring-1 ring-mint-400/50" : "bg-white/[0.05]",
                  )}
                >
                  <Headshot player={p} size={44} />
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate text-sm font-semibold">{name(p)}</span>
                    <span className="truncate text-xs text-white/50">
                      {confirmed
                        ? t("postgame.confirm.badge")
                        : (lineOf(live, p.id, t) ?? (p.jersey ? `#${p.jersey}` : ""))}
                    </span>
                  </span>
                  {canConfirm && !confirmed && (
                    <button
                      type="button"
                      onClick={() => onConfirm(p.id)}
                      aria-label={t("postgame.confirm.pickLabel", { player: name(p) })}
                      className="grid size-11 shrink-0 place-items-center rounded-full bg-mint-400/15 text-mint-400 transition hover:bg-mint-400/25"
                    >
                      <BadgeCheck className="size-5" />
                    </button>
                  )}
                  {confirmed && <BadgeCheck className="size-5 shrink-0 text-mint-400" aria-hidden />}
                  {!canConfirm && (
                    <button
                      type="button"
                      onClick={() => onShortlist(p.id, false)}
                      disabled={pending.has(p.id)}
                      aria-label={t("postgame.shortlist.remove", { player: name(p) })}
                      className="grid size-11 shrink-0 place-items-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {picking && (
          <div className="grid grid-cols-1 gap-2">
            {full && <p className="text-xs text-gold-400">{t("postgame.shortlist.full", { max: SHORTLIST_MAX })}</p>}
            <ul
              aria-label={t("postgame.shortlist.roster", { team: team.name })}
              className="grid grid-cols-3 gap-1.5 @lg:grid-cols-4 @3xl:grid-cols-5"
            >
              {ordered.map((p) => {
                const on = listed.some((e) => e.playerId === p.id);
                const line = lineOf(live, p.id, t);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      disabled={(!on && full) || pending.has(p.id)}
                      onClick={() => onShortlist(p.id, !on)}
                      className={cn(
                        "grid h-full w-full justify-items-center gap-1 rounded-2xl px-1.5 py-2.5 text-center transition disabled:opacity-35",
                        on ? "bg-court-500/20 ring-1 ring-court-400/60" : "bg-white/[0.04] hover:bg-white/[0.08]",
                      )}
                    >
                      <Headshot player={p} size={48} />
                      <span className="line-clamp-2 text-xs leading-tight font-semibold">{name(p)}</span>
                      <span className="text-[11px] leading-tight text-white/45">
                        {/* Wraps between stats, never inside one ("4 AST" stays whole). */}
                        {(line ?? [p.jersey && `#${p.jersey}`, p.position].filter(Boolean).join(" · "))
                          .split(" · ")
                          .map((part, i, all) => (
                            <Fragment key={i}>
                              <span className="whitespace-nowrap">
                                {part}
                                {i < all.length - 1 && "\u00a0·"}
                              </span>
                              {i < all.length - 1 && " "}
                            </Fragment>
                          ))}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5">
        {listed.map((e) => {
          const p = byId.get(e.playerId) ?? { id: e.playerId, name: e.playerId };
          return (
            <SetWithHistory
              key={e.playerId}
              list={setsFor(sets, team.id, e.playerId)}
              picked={picked}
              onToggle={onToggle}
              empty={running ? t("postgame.sets.writingFor") : t("postgame.sets.none")}
              title={
                <span className="flex items-center gap-2">
                  <Headshot player={p} size={28} />
                  <span className="truncate text-sm font-semibold">{name(p)}</span>
                </span>
              }
            />
          );
        })}
        <SetWithHistory
          list={setsFor(sets, team.id)}
          picked={picked}
          onToggle={onToggle}
          empty={running ? t("postgame.sets.writingFor") : t("postgame.sets.noneTeam")}
          title={
            <span className="flex items-center gap-2 text-sm font-semibold">
              <span className="grid size-7 place-items-center rounded-full bg-white/10">
                <UsersRound className="size-4 text-white/70" aria-hidden />
              </span>
              {t("postgame.sets.fallback")}
            </span>
          }
        />
      </div>
    </section>
  );
}
