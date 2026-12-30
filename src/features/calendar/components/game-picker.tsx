"use client";

import { CalendarX2, Check, ChevronLeft, Plus } from "lucide-react";
import Image from "next/image";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { SiteBadge } from "@/features/games/components/site-badge";
import { gameSite, gameTimeZone } from "@/features/games/time";
import { useI18n } from "@/i18n/client";
import { cityName, gameNote, teamName } from "@/i18n/names";
import { cn } from "@/lib/cn";
import { formatBeijingTime, formatGameTime } from "@/lib/format";
import type { Game, Team } from "@/lib/nba/types";
import { addMyGame, listUpcomingGames, removeMyGame } from "../actions";
import type { Conflict } from "../conflicts";
import { ConflictCard } from "./conflict-card";

/**
 * "Add games": pick a team, then tap the games she covers. Each tap saves right away, so the calendar
 * behind the sheet fills in as she goes. A game that clashes with her plans says so before she taps it, and a
 * tap shows why and what she could do instead; it is added only when she says "Add anyway".
 */
export function GamePicker({ teams, myGames }: { teams: Team[]; myGames: Game[] }) {
  const { locale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [team, setTeam] = useState<Team | null>(null);
  const [selected, toggle] = useOptimistic(new Set(myGames.map((g) => g.id)), (current, id: string) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="size-4" /> {t("calendar.addGames")}
      </Button>
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
          setTeam(null);
        }}
        title={team ? t("calendar.pickGame", { team: teamName(team, locale, true) }) : t("calendar.pickTeam")}
      >
        {team ? (
          <TeamGames team={team} selected={selected} toggle={toggle} onBack={() => setTeam(null)} />
        ) : (
          <TeamGrid teams={teams} myGames={myGames} onPick={setTeam} />
        )}
      </Dialog>
    </>
  );
}

function TeamGrid({ teams, myGames, onPick }: { teams: Team[]; myGames: Game[]; onPick: (team: Team) => void }) {
  const { locale, t } = useI18n();
  const count = (id: string) => myGames.filter((g) => g.home.team.id === id || g.away.team.id === id).length;
  return (
    <>
      <p className="mb-4 text-white/60">{t("calendar.pickTeamBody")}</p>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {teams.map((team) => {
          const n = count(team.id);
          return (
            <li key={team.id}>
              <button
                type="button"
                onClick={() => onPick(team)}
                className="relative flex w-full flex-col items-center gap-1.5 rounded-2xl bg-white/[0.04] p-3 text-center transition hover:bg-white/10"
              >
                <Image src={team.logo} alt="" width={40} height={40} />
                <span className="w-full truncate text-xs font-medium">{teamName(team, locale, true)}</span>
                {n > 0 && (
                  <span
                    aria-label={t("calendar.gamesCount", { n })}
                    className="absolute top-1.5 right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-court-500 px-1 text-[11px] font-bold text-night tabular"
                  >
                    {n}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function TeamGames({
  team,
  selected,
  toggle,
  onBack,
}: {
  team: Team;
  selected: Set<string>;
  toggle: (id: string) => void;
  onBack: () => void;
}) {
  const { locale, t } = useI18n();
  const [games, setGames] = useState<Game[] | null>(null);
  const [clashes, setClashes] = useState<Record<string, Conflict[]>>({});
  const [failed, setFailed] = useState(false);
  // The game whose clashes are showing, refused until she adds it anyway.
  const [refused, setRefused] = useState<{ id: string; conflicts: Conflict[] }>();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let live = true;
    listUpcomingGames(team.id).then(
      (list) => {
        if (!live) return;
        setGames(list.games);
        setClashes(list.conflicts);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [team.id]);

  const add = (game: Game, keep: boolean) =>
    startTransition(async () => {
      toggle(game.id);
      const result = await addMyGame(game.id, team.id, keep);
      // Refused: the optimistic tick goes with the transition, and the clashes show under the game.
      setRefused(result.ok ? undefined : { id: game.id, conflicts: result.conflicts ?? [] });
    });

  const onToggle = (game: Game) => {
    if (selected.has(game.id)) {
      startTransition(async () => {
        toggle(game.id);
        await removeMyGame(game.id);
      });
    } else if (clashes[game.id]?.length) {
      setRefused(refused?.id === game.id ? undefined : { id: game.id, conflicts: clashes[game.id] });
    } else add(game, false);
  };

  return (
    <div className="grid grid-cols-1 gap-3">
      <button
        type="button"
        onClick={onBack}
        className="-ml-1 flex w-fit items-center gap-1 rounded-full py-1 pr-3 pl-1 text-sm font-medium text-court-300 hover:bg-white/5"
      >
        <ChevronLeft className="size-4" /> {t("calendar.backToTeams")}
      </button>
      {failed ? (
        <p className="py-8 text-center text-white/45">{t("common.somethingWrong")}</p>
      ) : !games ? (
        <div className="grid gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-16 rounded-2xl" />
          ))}
        </div>
      ) : games.length === 0 ? (
        <p className="py-8 text-center text-white/45">{t("calendar.noUpcomingGames")}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-1.5">
          {games.map((game) => {
            const site = gameSite(game, team.id);
            const opponent = game.home.team.id === team.id ? game.away.team : game.home.team;
            const when = formatGameTime(game.date, locale, gameTimeZone(game));
            const on = selected.has(game.id);
            const clash = !on && Boolean(clashes[game.id]?.length);
            const showing = refused?.id === game.id && !on ? refused : undefined;
            const detail = [
              when.time,
              formatBeijingTime(game.date, locale, true),
              game.venue?.city && cityName(game.venue.city, locale),
              game.note && gameNote(game.note, locale),
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <li key={game.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-expanded={clash ? Boolean(showing) : undefined}
                  data-game={game.id}
                  data-clash={clash || undefined}
                  onClick={() => onToggle(game)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition",
                    on ? "bg-court-400/12 ring-1 ring-court-400/40" : "bg-white/[0.04] hover:bg-white/8",
                    showing && "rounded-b-none",
                  )}
                >
                  <span className="w-14 shrink-0 text-xs leading-tight font-medium text-white/55">{when.date}</span>
                  <Image src={opponent.logo} alt="" width={28} height={28} className="shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-semibold">
                        {site === "away" ? t("calendar.at") : t("calendar.vs")} {teamName(opponent, locale, true)}
                      </span>
                      <SiteBadge site={site} t={t} />
                    </span>
                    <span className="block truncate text-sm text-white/55">{detail}</span>
                    {clash && (
                      <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-rose-300">
                        <CalendarX2 aria-hidden className="size-3.5 shrink-0" />
                        <span className="truncate sm:hidden">{t("calendar.conflicts.badge")}</span>
                        <span className="hidden truncate sm:inline">{t("calendar.conflicts.willClash")}</span>
                      </span>
                    )}
                  </span>
                  <span
                    className={cn(
                      "flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-semibold",
                      on ? "bg-court-400 text-night" : "bg-white/10 text-white",
                    )}
                  >
                    {on ? <Check className="size-4" /> : <Plus className="size-4" />}
                    {on ? t("calendar.added") : t("calendar.addGame")}
                  </span>
                </button>
                {showing && (
                  <div
                    role="alert"
                    className="grid gap-2 rounded-b-2xl bg-white/[0.04] p-2.5 pt-1 ring-1 ring-white/5 ring-inset"
                  >
                    <p className="text-sm font-medium text-rose-300">{t("calendar.conflicts.refused")}</p>
                    {showing.conflicts.map((c) => (
                      <ConflictCard key={c.key} conflict={c} />
                    ))}
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" disabled={pending} onClick={() => add(game, true)}>
                        {t("calendar.conflicts.addAnyway")}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setRefused(undefined)}>
                        {t("calendar.conflicts.cancel")}
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
