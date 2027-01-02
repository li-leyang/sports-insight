"use client";

import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { formatDay } from "@/lib/format";
import { type PlayerNote, sourceHost } from "../model";

/** One note: its text, the day, its source as a link, and edit and delete when they are offered. */
export function NoteEntry({
  note,
  label,
  onEdit,
  onDelete,
  busy,
}: {
  note: PlayerNote;
  /** Shown before the date, e.g. the kind or the player. */
  label?: ReactNode;
  onEdit?: () => void;
  onDelete?: () => void;
  busy?: boolean;
}) {
  const { t, locale } = useI18n();
  return (
    <li className="grid gap-1.5 py-3 first:pt-0 last:pb-0" data-testid="player-note">
      <p className="leading-relaxed wrap-anywhere whitespace-pre-line text-white/85">{note.body}</p>
      <div className="flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/45">
        {label}
        <time dateTime={note.notedOn} className="tabular">
          {formatDay(note.notedOn, locale, { weekday: undefined, year: "numeric" })}
        </time>
        {note.sourceUrl && (
          <>
            <span aria-hidden>·</span>
            <a
              href={note.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-court-200 inline-flex min-w-0 items-center gap-1 text-court-300"
            >
              <ExternalLink className="size-3 shrink-0" aria-hidden />
              <span className="truncate">{sourceHost(note.sourceUrl)}</span>
            </a>
          </>
        )}
        {(onEdit || onDelete) && (
          <span className="ml-auto flex items-center">
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                aria-label={t("playerNotes.edit")}
                className="grid size-8 place-items-center rounded-full text-white/45 hover:bg-white/10 hover:text-white"
              >
                <Pencil className="size-3.5" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={onDelete}
                disabled={busy}
                aria-label={t("common.delete")}
                className="grid size-8 place-items-center rounded-full text-white/45 hover:bg-rose-400/15 hover:text-rose-400 disabled:opacity-50"
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </span>
        )}
      </div>
    </li>
  );
}
