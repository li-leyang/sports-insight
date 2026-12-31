"use client";

import { Plane } from "lucide-react";
import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/format";
import type { EventType } from "@/lib/supabase/database.types";
import { deleteEvent, saveEvent, type GuardedResult } from "../actions";
import { findConflicts, newConflicts, type Conflict, type Resolution } from "../conflicts";
import { kindStyle } from "../kinds";
import type { UserEvent } from "../model";
import { NEW_ID, planOf, withDraft, type PlanData } from "../plan-data";
import { ConflictCard, partyLabel } from "./conflict-card";

const types: EventType[] = ["interview", "practice", "other_game", "travel", "key", "personal", "other"];

/** Work she does where her games are: on a trip she gets there before it, and leaves after it. */
const ON_SITE = new Set<EventType>(["interview", "practice", "other_game"]);

type MoveTravel = Extract<Resolution, { kind: "moveTravel" }>;

interface Fields {
  starts_on: string;
  ends_on: string;
  start_time: string;
  end_time: string;
  location: string;
}

function readFields(form: HTMLFormElement): Fields {
  const data = new FormData(form);
  const get = (name: keyof Fields) => String(data.get(name) ?? "");
  return {
    starts_on: get("starts_on"),
    ends_on: get("ends_on"),
    start_time: get("start_time"),
    end_time: get("end_time"),
    location: get("location"),
  };
}

/** The clashes an event brings to her plans (with a travel day moved first, when given). */
function clashesOf(plan: PlanData, event: UserEvent, move?: MoveTravel): Conflict[] {
  const base = move
    ? withDraft(plan, { kind: "move", move: { stayId: move.stayId, leg: move.leg, day: move.day } })
    : plan;
  const before = findConflicts(planOf(base));
  const after = findConflicts(planOf(withDraft(base, { kind: "event", event })));
  return newConflicts(before, after, `event:${event.id}`);
}

/**
 * Adds or edits one of her events. With her plans, it shows what the event would clash with as she types. On a
 * travel day her games call for, the event takes the day and the travel moves out of its way (the day before or
 * after, as she picks), or she keeps both. Clashes left are hers to save anyway; the server checks again.
 */
export function EventForm({
  event,
  defaultDay,
  defaultType = "interview",
  plan,
  onDone,
}: {
  event?: UserEvent;
  defaultDay: string;
  defaultType?: EventType;
  /** Her plans, for the clashes; without them (on Today) the server says, on saving. */
  plan?: PlanData;
  onDone: () => void;
}) {
  const { locale, t } = useI18n();
  const [state, action, pending] = useActionState<GuardedResult, FormData>(saveEvent, { ok: false });
  const [type, setType] = useState<EventType>(event?.type ?? defaultType);
  const [allDay, setAllDay] = useState(!event?.startTime);
  const [deleting, startDelete] = useTransition();
  const [fields, setFields] = useState<Fields>({
    starts_on: event?.startsOn ?? defaultDay,
    ends_on: event?.endsOn ?? "",
    start_time: event?.startTime ?? "19:00",
    end_time: event?.endTime ?? "",
    location: event?.location ?? "",
  });
  // The day the travel moves to, or "keep" for both on one day; unset until she picks.
  const [travelChoice, setTravelChoice] = useState<string>();

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  const valid = /^\d{4}-\d{2}-\d{2}$/.test(fields.starts_on) && (!fields.ends_on || fields.ends_on >= fields.starts_on);
  const draft = useMemo<UserEvent>(
    () => ({
      id: event?.id ?? NEW_ID,
      title: event?.title ?? "",
      type,
      startsOn: fields.starts_on,
      endsOn: fields.ends_on || undefined,
      startTime: allDay ? undefined : fields.start_time || undefined,
      endTime: allDay ? undefined : fields.end_time || undefined,
      location: fields.location || undefined,
    }),
    [event, type, fields, allDay],
  );
  // Her plans without the event being edited, so it doesn't clash with itself.
  const base = useMemo(
    () => (plan && event ? { ...plan, events: plan.events.filter((e) => e.id !== event.id) } : plan),
    [plan, event],
  );
  const fresh = useMemo(() => (base && valid ? clashesOf(base, draft) : undefined), [base, valid, draft]);

  // A travel day her games call for, in the event's way.
  const travelClash =
    type === "travel"
      ? undefined
      : fresh?.find((c) => c.kind === "travelDay" && c.parties.some((p) => p.kind === "travel"));
  const travelParty = travelClash?.parties.find((p) => p.kind === "travel");
  const options = travelClash?.resolutions.filter((r): r is MoveTravel => r.kind === "moveTravel") ?? [];
  let defaultMove: MoveTravel | undefined;
  if (travelParty?.kind === "travel" && options.length) {
    // On the way to a trip's games, work there means arriving the day before; something at home, leaving after.
    // Coming home it's the other way around.
    const earlier = (travelParty.leg.leg === "in") === ON_SITE.has(type);
    const day = travelParty.travel.day;
    defaultMove = options.find((o) => (earlier ? o.day < day : o.day > day)) ?? options[0];
  }
  const choice =
    travelChoice === "keep" || options.some((o) => o.day === travelChoice)
      ? travelChoice!
      : (defaultMove?.day ?? (travelClash ? "keep" : undefined));
  const move = options.find((o) => o.day === choice);

  // What still clashes once the travel has moved as picked: hers to save anyway.
  const remaining = !base || !valid ? (state.conflicts ?? []) : move ? clashesOf(base, draft, move) : (fresh ?? []);
  const mustKeep = remaining.length > 0;

  return (
    <form action={action} onChange={(e) => setFields(readFields(e.currentTarget))} className="grid gap-5">
      {event && <input type="hidden" name="id" value={event.id} />}
      <input type="hidden" name="type" value={type} />
      {move && (
        <>
          <input type="hidden" name="travel_stay" value={move.stayId} />
          <input type="hidden" name="travel_leg" value={move.leg} />
          <input type="hidden" name="travel_day" value={move.day} />
        </>
      )}
      {mustKeep && <input type="hidden" name="keep" value="1" />}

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
          placeholder={type === "travel" ? t("calendar.travelEventTitle") : t("calendar.eventTitlePlaceholder")}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label={t("calendar.date")}>
          <Input type="date" name="starts_on" required defaultValue={event?.startsOn ?? defaultDay} />
        </Field>
        <Field label={t("calendar.endDate")} hint={t("common.optional")}>
          <Input type="date" name="ends_on" min={fields.starts_on || undefined} defaultValue={event?.endsOn} />
        </Field>
      </div>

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
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("calendar.startTime")}>
            <Input type="time" name="start_time" required defaultValue={event?.startTime ?? "19:00"} />
          </Field>
          <Field label={t("calendar.endTime")} hint={t("common.optional")}>
            <Input type="time" name="end_time" defaultValue={event?.endTime} />
          </Field>
        </div>
      ) : (
        <>
          <input type="hidden" name="start_time" value="" />
          <input type="hidden" name="end_time" value="" />
        </>
      )}

      <Field label={t("calendar.location")} hint={t("common.optional")}>
        <Input name="location" maxLength={200} defaultValue={event?.location} />
      </Field>
      <Field label={t("calendar.notes")} hint={t("common.optional")}>
        <Textarea name="notes" maxLength={2000} defaultValue={event?.notes} />
      </Field>

      {travelClash && travelParty && (
        <fieldset
          data-travel-choice
          className="grid gap-1 rounded-2xl bg-sky-400/10 p-3 ring-1 ring-sky-400/30 ring-inset"
        >
          <legend className="sr-only">
            {t("calendar.onTravelDay.title", { day: formatDay(travelClash.days[0], locale) })}
          </legend>
          <p aria-hidden className="flex items-center gap-2 font-semibold">
            <Plane className="size-4 shrink-0 text-sky-400" />
            {t("calendar.onTravelDay.title", { day: formatDay(travelClash.days[0], locale) })}
          </p>
          <p className="mb-1 text-sm text-white/70">
            {t("calendar.onTravelDay.body", { travel: partyLabel(travelParty, locale, t) })}
          </p>
          {[...options.map((o) => o.day), "keep"].map((value) => (
            <label
              key={value}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-white/5"
            >
              <input
                type="radio"
                name="travel_choice"
                value={value}
                checked={choice === value}
                onChange={() => setTravelChoice(value)}
                className="size-5 shrink-0 accent-sky-400"
              />
              <span className="text-sm font-medium">
                {value === "keep"
                  ? t("calendar.onTravelDay.keep")
                  : t("calendar.onTravelDay.move", { day: formatDay(value, locale) })}
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {remaining.length > 0 && (
        <div className="grid gap-2" role="status">
          {!base && <p className="text-sm font-medium text-rose-300">{t("calendar.conflicts.refusedSave")}</p>}
          {remaining.map((c) => (
            <ConflictCard key={c.key} conflict={c} />
          ))}
        </div>
      )}

      {state.error && (
        <p role="alert" className="text-sm text-rose-400">
          {t("common.somethingWrongBody")}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={pending} className="flex-1">
          {pending ? t("common.loading") : mustKeep ? t("calendar.conflicts.saveAnyway") : t("common.save")}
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
