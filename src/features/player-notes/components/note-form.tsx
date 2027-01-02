"use client";

import { useActionState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { type NoteFormState, saveNote } from "../actions";
import { NOTE_KINDS, NOTE_MAX, type NoteKind, type PlayerNote } from "../model";

/** Adds a note about a player, or changes one; `onDone` runs once it is saved. */
export function NoteForm({
  playerId,
  note,
  kind,
  today,
  onDone,
}: {
  playerId: string;
  note?: PlayerNote;
  /** The kind a new note starts as. */
  kind?: NoteKind;
  /** Her day, `YYYY-MM-DD`: a new note's date. */
  today: string;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [state, run, pending] = useActionState<NoteFormState, FormData>(saveNote, { ok: false });
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  return (
    <form action={run} className="grid gap-5">
      <input type="hidden" name="id" value={note?.id ?? ""} />
      <input type="hidden" name="player_id" value={playerId} />
      <Field label={t("playerNotes.kind")}>
        <Select name="kind" defaultValue={note?.kind ?? kind ?? "likes"}>
          {NOTE_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`playerNotes.kinds.${k}`)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("playerNotes.body")}>
        <Textarea
          name="body"
          required
          maxLength={NOTE_MAX}
          rows={5}
          defaultValue={note?.body}
          placeholder={t("playerNotes.bodyPlaceholder")}
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-[11rem_1fr] sm:gap-3">
        <Field label={t("playerNotes.notedOn")}>
          <Input type="date" name="noted_on" required defaultValue={note?.notedOn ?? today} />
        </Field>
        <Field label={t("playerNotes.source")} hint={t("common.optional")}>
          <Input
            type="url"
            name="source_url"
            inputMode="url"
            maxLength={NOTE_MAX}
            defaultValue={note?.sourceUrl}
            placeholder="https://"
          />
        </Field>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-rose-400">
          {state.error === "invalid" ? t("playerNotes.invalid") : t("common.somethingWrongBody")}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t("common.loading") : t("common.save")}
      </Button>
    </form>
  );
}
