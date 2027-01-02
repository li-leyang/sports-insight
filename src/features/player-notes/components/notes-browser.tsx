"use client";

import { NotebookPen, Search, SearchX } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState, useTransition } from "react";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { localePath } from "@/i18n/paths";
import { cn } from "@/lib/cn";
import { deleteNote } from "../actions";
import { byNewest, matchesNote, NOTE_KINDS, type NoteKind, type PlayerNote } from "../model";
import type { NotePlayer } from "../players";
import { Headshot } from "@/features/transactions/components/headshot";
import { KIND_STYLES, KindTag } from "./kind-tag";
import { NoteEntry } from "./note-entry";
import { NoteForm } from "./note-form";

/**
 * All her notes, searchable by player, word or link and filtered by kind, grouped by player (the player with the
 * newest note first), each note editable and deletable in place.
 */
export function NotesBrowser({
  notes,
  players,
  today,
}: {
  notes: PlayerNote[];
  players: Record<string, NotePlayer>;
  today: string;
}) {
  const { t, locale } = useI18n();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<NoteKind | "all">("all");
  const [editing, setEditing] = useState<PlayerNote>();
  const [pending, start] = useTransition();
  const close = useCallback(() => setEditing(undefined), []);

  const shown = useMemo(
    () =>
      notes.filter(
        (n) => (kind === "all" || n.kind === kind) && matchesNote(n, query, players[n.playerId]?.names ?? []),
      ),
    [notes, players, query, kind],
  );
  const groups = useMemo(() => {
    const byPlayer = new Map<string, PlayerNote[]>();
    for (const n of [...shown].sort(byNewest)) byPlayer.set(n.playerId, [...(byPlayer.get(n.playerId) ?? []), n]);
    return [...byPlayer.entries()];
  }, [shown]);

  if (!notes.length)
    return (
      <Card>
        <EmptyState icon={<NotebookPen />} title={t("playerNotes.noneYet")} body={t("playerNotes.noneYetBody")} />
      </Card>
    );

  const remove = (id: string) => {
    if (!confirm(t("playerNotes.confirmDelete"))) return;
    start(() => deleteNote(id));
  };
  const chip = "h-9 shrink-0 rounded-full px-3.5 text-sm font-medium transition";
  return (
    <div className="grid gap-4">
      <div className="grid gap-3">
        <label className="relative block">
          <span className="sr-only">{t("playerNotes.search")}</span>
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-white/40" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("playerNotes.searchPlaceholder")}
            className="pl-11"
          />
        </label>
        <div
          role="group"
          aria-label={t("playerNotes.kind")}
          className="-mx-1 scrollbar-none flex gap-2 overflow-x-auto px-1"
        >
          {(["all", ...NOTE_KINDS] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={cn(
                chip,
                kind === k
                  ? k === "all"
                    ? "bg-white text-night"
                    : cn(KIND_STYLES[k], "ring-1 ring-current/40 ring-inset")
                  : "bg-white/[0.06] text-white/60 hover:bg-white/10 hover:text-white",
              )}
            >
              {k === "all" ? t("playerNotes.allKinds") : t(`playerNotes.kinds.${k}`)}
            </button>
          ))}
        </div>
        <p className="text-xs text-white/45" aria-live="polite">
          {shown.length === 1 ? t("playerNotes.countOne") : t("playerNotes.count", { n: shown.length })}
        </p>
      </div>
      {groups.length === 0 ? (
        <Card>
          <EmptyState icon={<SearchX />} title={t("playerNotes.noMatch")} />
        </Card>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {groups.map(([playerId, list]) => {
            const player = players[playerId];
            return (
              <Card key={playerId} className="p-4 sm:p-5">
                <Link
                  href={localePath(locale, `/players/${playerId}`)}
                  className="mb-3 flex w-fit items-center gap-3 rounded-full pr-2 hover:text-court-300"
                >
                  <Headshot photo={player?.photo} size={40} />
                  <h2 className="font-semibold">{player?.name ?? playerId}</h2>
                </Link>
                <ul className="divide-y divide-white/[0.06]">
                  {list.map((n) => (
                    <NoteEntry
                      key={n.id}
                      note={n}
                      label={<KindTag kind={n.kind} t={t} />}
                      busy={pending}
                      onEdit={() => setEditing(n)}
                      onDelete={() => remove(n.id)}
                    />
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      )}
      <Dialog open={editing !== undefined} onClose={close} title={t("playerNotes.editTitle")}>
        {editing && <NoteForm playerId={editing.playerId} note={editing} today={today} onDone={close} />}
      </Dialog>
    </div>
  );
}
