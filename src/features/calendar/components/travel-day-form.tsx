"use client";

import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { formatDay } from "@/lib/format";
import { moveTravelDay, resetTravelDay, saveTravelDay } from "../actions";
import { findConflicts, newConflicts } from "../conflicts";
import { planOf, withDraft, type PlanData } from "../plan-data";
import { legOf, type TravelDay } from "../stays";
import { ConflictCard, partyLabel } from "./conflict-card";

/**
 * A travel day her games call for, moved to another day, dropped (she drives over, or stays on), or put back
 * on the day her games call for. Shows what the new day would clash with before she saves it. The keyboard's
 * way to do what dragging a stay's edge does.
 */
export function TravelDayForm({
  travel,
  initialDay,
  plan,
  onDone,
}: {
  travel: TravelDay;
  /** Where a dragged travel day landed, to look at before saving; else the day it is on. */
  initialDay?: string;
  plan?: PlanData;
  onDone: () => void;
}) {
  const { locale, t } = useI18n();
  const leg = legOf(travel);
  const planned = travel.planned ?? travel.day;
  const [day, setDay] = useState(initialDay ?? travel.day);
  const [pending, start] = useTransition();
  const stay = leg.leg === "in" ? travel.to! : travel.from!;
  // To a stay: by its first game day; away from one: from its last game day on.
  const bounds = leg.leg === "in" ? { max: stay.firstDay } : { min: stay.lastDay };

  const clashes = useMemo(() => {
    if (!plan || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
    const before = findConflicts(planOf(plan));
    const after = findConflicts(planOf(withDraft(plan, { kind: "move", move: { ...leg, day } })));
    return newConflicts(before, after, `travel:${leg.stayId}:${leg.leg}`);
  }, [plan, day, leg]);

  const run = (job: () => Promise<void>) =>
    start(async () => {
      await job();
      onDone();
    });

  return (
    <div className="grid gap-5">
      <div className="grid gap-1">
        <p className="font-semibold">{partyLabel({ kind: "travel", id: "", travel, leg }, locale, t)}</p>
        <p className="text-sm text-white/60">{t("calendar.travelDay.planned", { day: formatDay(planned, locale) })}</p>
      </div>
      <Field label={t("calendar.travelDay.day")}>
        <Input type="date" value={day} {...bounds} required onChange={(e) => setDay(e.target.value)} />
      </Field>
      {clashes.length > 0 && (
        <div className="grid gap-2" role="status">
          {clashes.map((c) => (
            <ConflictCard key={c.key} conflict={c} />
          ))}
        </div>
      )}
      <Button
        size="lg"
        disabled={pending || !day}
        onClick={() => run(async () => void (await saveTravelDay(leg.stayId, leg.leg, day, clashes.length > 0)))}
      >
        {clashes.length ? t("calendar.conflicts.saveAnyway") : t("calendar.travelDay.save")}
      </Button>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() => run(() => moveTravelDay(leg.stayId, leg.leg, null))}
        >
          {t("calendar.travelDay.none")}
        </Button>
        {travel.planned && (
          <Button variant="ghost" disabled={pending} onClick={() => run(() => resetTravelDay(leg.stayId, leg.leg))}>
            {t("calendar.travelDay.reset", { day: formatDay(planned, locale) })}
          </Button>
        )}
      </div>
      <p className="-mt-3 text-sm text-white/45">{t("calendar.travelDay.noneBody")}</p>
    </div>
  );
}
