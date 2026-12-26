"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import type { EventType } from "@/lib/supabase/database.types";
import { deleteEvent, saveEvent, type EventFormState } from "../actions";
import { kindStyle } from "../kinds";
import type { UserEvent } from "../model";

const types: EventType[] = ["interview", "travel", "key", "personal"];

export function EventForm({
  event,
  defaultDay,
  onDone,
}: {
  event?: UserEvent;
  defaultDay: string;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<EventFormState, FormData>(saveEvent, { ok: false });
  const [type, setType] = useState<EventType>(event?.type ?? "interview");
  const [allDay, setAllDay] = useState(!event?.startTime);
  const [deleting, startDelete] = useTransition();

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form action={action} className="grid gap-5">
      {event && <input type="hidden" name="id" value={event.id} />}
      <input type="hidden" name="type" value={type} />

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium text-white/70">{t("calendar.eventType")}</legend>
        <div className="grid grid-cols-2 gap-2">
          {types.map((value) => {
            const { icon: Icon, chip } = kindStyle[value];
            const selected = value === type;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => setType(value)}
                className={cn(
                  "flex h-12 items-center gap-2 rounded-2xl border px-3 text-left text-sm font-medium transition",
                  selected ? cn("border-transparent", chip) : "border-white/10 text-white/60 hover:bg-white/5",
                )}
              >
                <Icon className="size-4 shrink-0" />
                {t(`calendar.types.${value}`)}
              </button>
            );
          })}
        </div>
      </fieldset>

      <Field label={t("calendar.eventTitle")}>
        <Input
          name="title"
          required
          maxLength={200}
          defaultValue={event?.title}
          placeholder={t("calendar.eventTitlePlaceholder")}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label={t("calendar.date")}>
          <Input type="date" name="starts_on" required defaultValue={event?.startsOn ?? defaultDay} />
        </Field>
        <Field label={t("calendar.endDate")} hint={t("common.optional")}>
          <Input type="date" name="ends_on" defaultValue={event?.endsOn} />
        </Field>
      </div>

      <div className="grid grid-cols-2 items-end gap-3">
        <label className="flex h-12 cursor-pointer items-center gap-3 rounded-2xl border border-white/10 px-4">
          <input
            type="checkbox"
            checked={allDay}
            onChange={(e) => setAllDay(e.target.checked)}
            className="size-5 accent-court-500"
          />
          <span className="font-medium">{t("calendar.allDay")}</span>
        </label>
        {!allDay ? (
          <Field label={t("calendar.startTime")}>
            <Input type="time" name="start_time" required defaultValue={event?.startTime ?? "19:00"} />
          </Field>
        ) : (
          <input type="hidden" name="start_time" value="" />
        )}
      </div>

      <Field label={t("calendar.location")} hint={t("common.optional")}>
        <Input name="location" maxLength={200} defaultValue={event?.location} />
      </Field>
      <Field label={t("calendar.notes")} hint={t("common.optional")}>
        <Textarea name="notes" maxLength={2000} defaultValue={event?.notes} />
      </Field>

      {state.error && (
        <p role="alert" className="text-sm text-rose-400">
          {t("common.somethingWrongBody")}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={pending} className="flex-1">
          {pending ? t("common.loading") : t("common.save")}
        </Button>
        {event && (
          <Button
            type="button"
            variant="danger"
            size="lg"
            disabled={deleting}
            onClick={() => {
              if (!confirm(t("calendar.confirmDelete"))) return;
              startDelete(async () => {
                await deleteEvent(event.id);
                onDone();
              });
            }}
          >
            {t("common.delete")}
          </Button>
        )}
      </div>
    </form>
  );
}
