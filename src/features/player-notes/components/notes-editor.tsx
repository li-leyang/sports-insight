"use client";

import { Lock, NotebookPen, Plus } from "lucide-react";
import { useCallback, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/client";
import { deleteNote } from "../actions";
import { groupByKind, type NoteKind, type PlayerNote } from "../model";
import { KindTag } from "./kind-tag";
import { NoteEntry } from "./note-entry";
import { NoteForm } from "./note-form";

type Editing = { note?: PlayerNote; kind?: NoteKind } | undefined;

/**
 * Her notes on one player, by kind, to add to, change and delete. Hers alone: the card says so, and row level
 * security keeps everyone else out.
 */
export function NotesEditor({
  playerId,
  notes,
  today,
  failed,
}: {
  playerId: string;
  notes: PlayerNote[];
  today: string;
  failed: boolean;
}) {
  const { t } = useI18n();
  const [editing, setEditing] = useState<Editing>();
  const [pending, start] = useTransition();
  const close = useCallback(() => setEditing(undefined), []);
  const groups = groupByKind(notes);
  const remove = (id: string) => {
    if (!confirm(t("playerNotes.confirmDelete"))) return;
    start(() => deleteNote(id));
  };
  return (
    <section aria-labelledby="my-notes-title">
      <CardHeader
        title={<span id="my-notes-title">{t("playerNotes.title")}</span>}
        icon={<NotebookPen className="size-4" />}
        action={
          !failed && (
            <Button variant="secondary" size="sm" onClick={() => setEditing({})}>
              <Plus className="size-4" />
              {t("playerNotes.add")}
            </Button>
          )
        }
      />
      <p className="-mt-2 mb-4 flex items-center gap-1.5 text-xs text-white/45">
        <Lock className="size-3" aria-hidden />
        {t("playerNotes.privateHint")}
      </p>
      {failed ? (
        <p className="text-sm text-white/55">{t("playerNotes.loadFailed")}</p>
      ) : groups.length === 0 ? (
        <p className="text-sm leading-relaxed text-white/55">{t("playerNotes.empty")}</p>
      ) : (
        // Two columns of kinds on wide screens, each kind kept whole.
        <div className="gap-x-10 lg:columns-2">
          {groups.map((g) => (
            <section
              key={g.kind}
              aria-label={t(`playerNotes.kinds.${g.kind}`)}
              className="mb-5 grid break-inside-avoid gap-2 last:mb-0"
            >
              <div className="flex items-center justify-between gap-3">
                <KindTag kind={g.kind} t={t} />
                <button
                  type="button"
                  onClick={() => setEditing({ kind: g.kind })}
                  aria-label={t("playerNotes.addKind", { kind: t(`playerNotes.kinds.${g.kind}`) })}
                  className="grid size-8 place-items-center rounded-full text-white/40 hover:bg-white/10 hover:text-white"
                >
                  <Plus className="size-4" />
                </button>
              </div>
              <ul className="divide-y divide-white/[0.06]">
                {g.notes.map((n) => (
                  <NoteEntry
                    key={n.id}
                    note={n}
                    busy={pending}
                    onEdit={() => setEditing({ note: n })}
                    onDelete={() => remove(n.id)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <Dialog
        open={editing !== undefined}
        onClose={close}
        title={editing?.note ? t("playerNotes.editTitle") : t("playerNotes.newTitle")}
      >
        <NoteForm playerId={playerId} note={editing?.note} kind={editing?.kind} today={today} onDone={close} />
      </Dialog>
    </section>
  );
}
