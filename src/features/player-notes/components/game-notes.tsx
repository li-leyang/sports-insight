import { ArrowRight, Lock, NotebookPen } from "lucide-react";
import Link from "next/link";
import { Card, CardHeader } from "@/components/ui/card";
import { Headshot } from "@/features/transactions/components/headshot";
import { teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import { getRoster } from "@/lib/espn/client";
import { formatDay } from "@/lib/format";
import { groupByKind } from "../model";
import { notePlayers } from "../players";
import { readNotesFor } from "../store";
import { KindTag } from "./kind-tag";

/** Notes shown per player before "all notes": his newest of each kind. */
const PER_KIND = 1;

/**
 * Her notes on the players of a game's two teams, beside the prep and post-game tools: each player she has notes
 * on, with his newest note of each kind and a link to all of them. Nothing when she has none on either roster.
 * Read on the server for her alone; never part of what a model is sent.
 */
export async function GameNotes({ teams }: { teams: { id: string; name: string; shortName?: string }[] }) {
  const rosters = await Promise.all(teams.map((team) => getRoster(team.id).catch(() => [])));
  const teamOf = new Map(rosters.flatMap((roster, i) => roster.map((p) => [p.id, teams[i]] as const)));
  const [read, locale, t] = await Promise.all([readNotesFor([...teamOf.keys()]), getLocale(), getT()]);
  if (!read.data) return null;
  if (read.failed)
    return (
      <Card>
        <CardHeader title={t("playerNotes.forGame")} icon={<NotebookPen className="size-4" />} />
        <p className="text-sm text-white/55">{t("playerNotes.loadFailed")}</p>
      </Card>
    );
  if (!read.data.length) return null;
  const order = [...new Set(read.data.map((n) => n.playerId))];
  const players = await notePlayers(order, locale);
  return (
    <Card>
      <CardHeader title={t("playerNotes.forGame")} icon={<NotebookPen className="size-4" />} className="mb-1" />
      <p className="mb-4 flex items-center gap-1.5 text-xs text-white/45">
        <Lock className="size-3" aria-hidden />
        {t("playerNotes.privateHint")}
      </p>
      <ul className="grid gap-x-6 gap-y-5 lg:grid-cols-2">
        {order.map((id) => {
          const player = players.get(id);
          const team = teamOf.get(id);
          const notes = read.data!.filter((n) => n.playerId === id);
          const groups = groupByKind(notes);
          return (
            <li key={id} className="grid content-start gap-2.5" data-testid="game-player-notes">
              <div className="flex items-center gap-3">
                <Headshot photo={player?.photo} size={36} />
                <div className="min-w-0 flex-1">
                  <Link href={localePath(locale, `/players/${id}`)} className="font-semibold hover:text-court-300">
                    {player?.name ?? id}
                  </Link>
                  {team && <span className="ml-2 text-xs text-white/45">{teamName(team, locale, true)}</span>}
                </div>
                <Link
                  href={localePath(locale, `/players/${id}#my-notes`)}
                  className="hover:text-court-200 flex h-8 shrink-0 items-center gap-1 text-xs font-medium text-court-300"
                >
                  {t("playerNotes.allForPlayer", { n: notes.length })}
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
              <ul className="grid gap-3 sm:pl-12">
                {groups.flatMap((g) =>
                  g.notes.slice(0, PER_KIND).map((n) => (
                    <li key={n.id} className="grid gap-1 text-sm">
                      <div className="flex items-center gap-2 text-xs text-white/45">
                        <KindTag kind={n.kind} t={t} />
                        <time dateTime={n.notedOn} className="tabular">
                          {formatDay(n.notedOn, locale, { weekday: undefined, year: "numeric" })}
                        </time>
                      </div>
                      <p className="line-clamp-3 leading-relaxed wrap-anywhere whitespace-pre-line text-white/80">
                        {n.body}
                      </p>
                    </li>
                  )),
                )}
              </ul>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
