"use client";

import { useId, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { cityName } from "@/i18n/names";
import { formatDay } from "@/lib/format";
import { moveTravelDay, resetTravelDay, resetTravelDestination, saveTravelDay } from "../actions";
import { findConflicts, newConflicts, type Conflict } from "../conflicts";
import { CITY_NAMES, knownCity, sameCity } from "../metros";
import { draftParties, planOf, withDraft, type Draft, type PlanData } from "../plan-data";
import { legKey, legOf, routesOf, type TravelDay, type TravelDestination } from "../stays";
import { ConflictCard } from "./conflict-card";
import { RouteCard } from "./route-card";
import { travelLabel } from "./travel-label";

/** Where the form sends the travel: `save` for the server (undefined: unchanged, null: home, else the city typed). */
interface Destination {
  save?: string | null;
  /** The same, as a draft to check for clashes, when the city is a listed one (else the server checks it). */
  draft?: TravelDestination | null;
}

/**
 * A travel day her games call for, moved to another day, dropped (she drives over, or stays on), or put back
 * on the day her games call for. The travel after a stay can also take her to another city instead of home,
 * and back home again. Shows what the change would clash with, and her route with it, before she saves it. The
 * keyboard's way to do what dragging a stay's edge does.
 */
export function TravelDayForm({
  travel,
  initialDay,
  plan,
  homeCity,
  onDone,
}: {
  travel: TravelDay;
  /** Where a dragged travel day landed, to look at before saving; else the day it is on. */
  initialDay?: string;
  plan?: PlanData;
  /** Her home city's English name. */
  homeCity: string;
  onDone: () => void;
}) {
  const { locale, t } = useI18n();
  const id = useId();
  const leg = useMemo(() => legOf(travel), [travel]);
  const planned = travel.planned ?? travel.day;
  const [day, setDay] = useState(initialDay ?? travel.day);
  const [goTo, setGoTo] = useState<"home" | "other">(travel.toCity ? "other" : "home");
  const [city, setCity] = useState(travel.toCity ? cityName(travel.toCity.city, locale) : "");
  const [refused, setRefused] = useState<{ conflicts?: Conflict[]; notFound?: boolean }>({});
  const [pending, start] = useTransition();
  const stay = leg.leg === "in" ? travel.to : travel.from;
  // To a stay: by its first game day; away from one: from its last game day on.
  const bounds = leg.leg === "in" ? { max: stay?.firstDay } : leg.leg === "out" ? { min: stay?.lastDay } : {};
  // Only the travel out of a stay can go somewhere her games don't say.
  const canChooseCity = leg.leg === "out";
  const validDay = /^\d{4}-\d{2}-\d{2}$/.test(day);

  const destination = useMemo((): Destination => {
    if (!canChooseCity) return {};
    if (goTo === "home") return travel.toCity ? { save: null, draft: null } : {};
    const typed = city.trim();
    if (!typed) return {};
    const place = knownCity(typed);
    if (travel.toCity && place && sameCity(place, travel.toCity)) return {};
    if (place && plan && sameCity(place, plan.home)) return travel.toCity ? { save: null, draft: null } : {};
    return { save: typed, draft: place ? { stayId: leg.stayId, place } : undefined };
  }, [canChooseCity, goTo, city, travel.toCity, plan, leg.stayId]);
  const draft = useMemo(
    (): Draft => ({ kind: "move", move: { ...leg, day }, destination: destination.draft }),
    [leg, day, destination.draft],
  );

  const clashes = useMemo(() => {
    if (!plan || !validDay) return [];
    const before = findConflicts(planOf(plan));
    return newConflicts(before, findConflicts(planOf(withDraft(plan, draft))), draftParties(plan, draft));
  }, [plan, draft, validDay]);
  const shownClashes = refused.conflicts?.length ? refused.conflicts : clashes;

  // Her route with the change, so she sees where each travel day takes her from here on.
  const route = useMemo(() => {
    if (!plan || !validDay) return undefined;
    const key = legKey(leg);
    return routesOf(planOf(withDraft(plan, draft)).travel).find((r) => r.some((x) => legKey(legOf(x)) === key));
  }, [plan, draft, validDay, leg]);

  const run = (job: () => Promise<void>) =>
    start(async () => {
      await job();
      onDone();
    });
  const save = () =>
    start(async () => {
      const result = await saveTravelDay(leg.stayId, leg.leg, day, shownClashes.length > 0, destination.save);
      if (result.ok) return onDone();
      setRefused({ conflicts: result.conflicts, notFound: result.error === "place" });
    });
  const changed = day !== travel.day || destination.save !== undefined;
  const option =
    "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 text-[15px] font-medium hover:bg-white/5";

  return (
    <div className="grid gap-5">
      <div className="grid gap-1">
        <p className="font-semibold">{travelLabel(travel, locale, t)}</p>
        <p className="text-sm text-white/60">{t("calendar.travelDay.planned", { day: formatDay(planned, locale) })}</p>
      </div>
      {canChooseCity && (
        <fieldset
          data-destination
          className="grid gap-1 rounded-2xl bg-white/[0.04] p-3 ring-1 ring-white/10 ring-inset"
        >
          <legend className="sr-only">{t("calendar.destination.legend")}</legend>
          <p aria-hidden className="px-2 pb-1 text-sm font-medium text-white/70">
            {t("calendar.destination.legend")}
          </p>
          <label className={option}>
            <input
              type="radio"
              name={`${id}-go`}
              checked={goTo === "home"}
              onChange={() => setGoTo("home")}
              className="size-5 shrink-0 accent-sky-400"
            />
            {t("calendar.destination.home", { city: cityName(homeCity, locale) })}
          </label>
          <label className={option}>
            <input
              type="radio"
              name={`${id}-go`}
              checked={goTo === "other"}
              onChange={() => setGoTo("other")}
              className="size-5 shrink-0 accent-sky-400"
            />
            {t("calendar.destination.other")}
          </label>
          {goTo === "other" && (
            <div className="grid gap-2 px-2 pt-1 pb-1">
              <Field label={t("calendar.destination.city")}>
                <Input
                  list={`${id}-cities`}
                  value={city}
                  maxLength={120}
                  autoComplete="off"
                  placeholder={t("calendar.destination.cityPlaceholder")}
                  aria-invalid={refused.notFound || undefined}
                  onChange={(e) => {
                    setCity(e.target.value);
                    setRefused({});
                  }}
                />
              </Field>
              <datalist id={`${id}-cities`}>
                {CITY_NAMES.map((name) => (
                  <option key={name} value={cityName(name, locale)} />
                ))}
              </datalist>
              {refused.notFound ? (
                <p role="alert" className="text-sm text-rose-400">
                  {t("calendar.destination.notFound")}
                </p>
              ) : (
                <p className="text-sm text-white/50">{t("calendar.destination.cityHint")}</p>
              )}
            </div>
          )}
        </fieldset>
      )}
      <Field label={t("calendar.travelDay.day")}>
        <Input
          type="date"
          value={day}
          {...bounds}
          required
          onChange={(e) => {
            setDay(e.target.value);
            setRefused({});
          }}
        />
      </Field>
      {shownClashes.length > 0 && (
        <div className="grid gap-2" role="status">
          {shownClashes.map((c) => (
            <ConflictCard key={c.key} conflict={c} />
          ))}
        </div>
      )}
      {route && route.length > 0 && <RouteCard route={route} homeCity={homeCity} highlight={legKey(leg)} />}
      <Button size="lg" disabled={pending || !validDay || (canChooseCity && !changed)} onClick={save}>
        {shownClashes.length
          ? t("calendar.conflicts.saveAnyway")
          : canChooseCity
            ? t("common.save")
            : t("calendar.travelDay.save")}
      </Button>
      <div className="flex flex-wrap gap-2">
        {leg.leg !== "back" && (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => run(() => moveTravelDay(leg.stayId, leg.leg, null))}
          >
            {t("calendar.travelDay.none")}
          </Button>
        )}
        {travel.planned && (
          <Button variant="ghost" disabled={pending} onClick={() => run(() => resetTravelDay(leg.stayId, leg.leg))}>
            {t("calendar.travelDay.reset", { day: formatDay(planned, locale) })}
          </Button>
        )}
        {travel.toCity && (
          <Button variant="ghost" disabled={pending} onClick={() => run(() => resetTravelDestination(leg.stayId))}>
            {t("calendar.destination.reset")}
          </Button>
        )}
      </div>
      {leg.leg !== "back" && <p className="-mt-3 text-sm text-white/45">{t("calendar.travelDay.noneBody")}</p>}
    </div>
  );
}
