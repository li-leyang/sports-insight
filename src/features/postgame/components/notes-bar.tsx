"use client";

import { ChevronDown, NotebookPen, SendHorizontal } from "lucide-react";
import { useState, useTransition } from "react";
import { useOffline } from "@/features/pwa/offline-status";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { addNoteAction } from "../actions";
import { NOTE_MAX } from "../inputs";
import type { NoteView } from "../types";
import { stampLabel } from "./labels";

/**
 * The sideline notes, always at the top of the page: one line to type what she sees courtside (Enter saves),
 * stamped by the server with the game's period, clock and score, and the notes so far under it. Notes can't be
 * edited or deleted: they are her record of the game.
 */
export function NotesBar({
  gameId,
  notes,
  onAdded,
  abbr,
}: {
  gameId: string;
  notes: NoteView[];
  onAdded: (note: NoteView) => void;
  abbr: { away: string; home: string };
}) {
  const { t, locale } = useI18n();
  const [body, setBody] = useState("");
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const [saving, startSaving] = useTransition();
  const latest = notes.at(-1);
  // Each note saves at once: offline, the box stays for the note until the connection is back.
  const { offline } = useOffline();

  const save = () => {
    const text = body.trim();
    if (!text || saving || offline) return;
    setError(false);
    startSaving(async () => {
      const result = await addNoteAction({ gameId, body: text });
      if (result.ok) {
        onAdded(result.value);
        setBody("");
      } else setError(true);
    });
  };

  return (
    <div className="sticky top-[calc(max(0.75rem,env(safe-area-inset-top))+3.25rem)] z-20 -mx-4 bg-ink-950 px-4 pt-1 pb-1 sm:-mx-6 sm:px-6 lg:top-0 lg:-mx-10 lg:px-10 lg:pt-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="flex items-center gap-2"
      >
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] pl-3.5 transition focus-within:border-court-400/70">
          <NotebookPen className="size-5 shrink-0 text-court-300" aria-hidden />
          <span className="sr-only">{t("postgame.notes.label")}</span>
          <input
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={NOTE_MAX}
            enterKeyHint="send"
            autoComplete="off"
            placeholder={t("postgame.notes.placeholder")}
            className="h-12 min-w-0 flex-1 bg-transparent pr-2 text-base text-white outline-none placeholder:text-white/35"
          />
        </label>
        <button
          type="submit"
          disabled={!body.trim() || saving || offline}
          aria-label={t("postgame.notes.save")}
          className="grid size-12 shrink-0 place-items-center rounded-2xl bg-court-500 text-ink-950 transition active:scale-95 disabled:opacity-40"
        >
          <SendHorizontal className="size-5" />
        </button>
      </form>
      <div className="flex min-h-11 items-center gap-2 text-sm text-white/50">
        {error ? (
          <span role="alert" className="text-rose-400">
            {t("postgame.notes.failed")}
          </span>
        ) : latest ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="flex h-11 min-w-0 flex-1 items-center gap-1.5 text-left transition hover:text-white/80"
          >
            <ChevronDown className={cn("size-4 shrink-0 transition", open && "rotate-180")} aria-hidden />
            <span className="shrink-0 font-medium text-white/70">{t("postgame.notes.count", { n: notes.length })}</span>
            {!open && (
              <span className="truncate">
                {stampLabel(latest, abbr, t, locale)} · {latest.body}
              </span>
            )}
          </button>
        ) : (
          <span className="truncate">{t("postgame.notes.hint")}</span>
        )}
      </div>
      {open && notes.length > 0 && (
        <ol aria-label={t("postgame.notes.list")} className="mt-1 grid max-h-56 gap-1 overflow-y-auto pb-1">
          {[...notes].reverse().map((n) => (
            <li key={n.id} className="rounded-xl bg-white/[0.04] px-3 py-2 text-sm">
              <span className="mr-2 text-xs font-medium whitespace-nowrap text-court-300 tabular">
                {stampLabel(n, abbr, t, locale)}
              </span>
              <span className="text-white/85">{n.body}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
