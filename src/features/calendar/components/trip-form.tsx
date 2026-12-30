"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { Trip } from "@/features/trips/types";
import { useI18n } from "@/i18n/client";
import { saveCalendarTrip, type GuardedResult } from "../actions";
import { findConflicts, newConflicts } from "../conflicts";
import { knownCity } from "../metros";
import { NEW_ID, planOf, withDraft, type PlanData } from "../plan-data";
import { ConflictCard } from "./conflict-card";

/**
 * A trip, added or edited on the calendar: Trips' form, checked against her games as she types (a game in
 * another city on the trip clashes). Clashes left are hers to save anyway; the server checks again.
 */
export function CalendarTripForm({
  trip,
  defaultDay,
  plan,
  onDone,
}: {
  trip?: Trip;
  defaultDay: string;
  plan?: PlanData;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<GuardedResult, FormData>(saveCalendarTrip, { ok: false });
  const [fields, setFields] = useState({
    city: trip?.city ?? "",
    starts_on: trip?.startsOn ?? defaultDay,
    ends_on: trip?.endsOn ?? defaultDay,
  });
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  const clashes = useMemo(() => {
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(fields.starts_on) && fields.ends_on >= fields.starts_on;
    if (!plan || !valid) return state.conflicts ?? [];
    const draft: Trip = {
      id: trip?.id ?? NEW_ID,
      name: trip?.name ?? "",
      city: fields.city || undefined,
      startsOn: fields.starts_on,
      endsOn: fields.ends_on,
      flights: trip?.flights ?? [],
      hotels: trip?.hotels ?? [],
    };
    const base = trip ? { ...plan, trips: plan.trips.filter((x) => x.id !== trip.id) } : plan;
    const place = knownCity(draft.city) ?? (trip ? plan.tripPlaces[trip.id] : undefined);
    const before = findConflicts(planOf(base));
    const after = findConflicts(planOf(withDraft(base, { kind: "trip", trip: draft, place })));
    return newConflicts(before, after, `trip:${draft.id}`);
  }, [plan, trip, fields, state.conflicts]);

  return (
    <form
      action={action}
      onChange={(e) => {
        const data = new FormData(e.currentTarget);
        setFields({
          city: String(data.get("city") ?? ""),
          starts_on: String(data.get("starts_on") ?? ""),
          ends_on: String(data.get("ends_on") ?? ""),
        });
      }}
      className="grid gap-5"
    >
      <input type="hidden" name="id" value={trip?.id ?? ""} />
      {clashes.length > 0 && <input type="hidden" name="keep" value="1" />}
      <Field label={t("trips.tripName")}>
        <Input
          name="name"
          required
          maxLength={200}
          defaultValue={trip?.name}
          placeholder={t("trips.tripNamePlaceholder")}
        />
      </Field>
      <Field label={t("trips.city")} hint={t("common.optional")}>
        <Input name="city" maxLength={120} defaultValue={trip?.city} placeholder={t("trips.cityPlaceholder")} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("trips.startDate")}>
          <Input type="date" name="starts_on" required defaultValue={fields.starts_on} />
        </Field>
        <Field label={t("trips.endDate")}>
          <Input type="date" name="ends_on" required min={fields.starts_on} defaultValue={fields.ends_on} />
        </Field>
      </div>
      {clashes.length > 0 && (
        <div className="grid gap-2" role="status">
          {clashes.map((c) => (
            <ConflictCard key={c.key} conflict={c} />
          ))}
        </div>
      )}
      {state.error && (
        <p role="alert" className="text-sm text-rose-400">
          {t("common.somethingWrongBody")}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t("common.loading") : clashes.length ? t("calendar.conflicts.saveAnyway") : t("common.save")}
      </Button>
    </form>
  );
}
