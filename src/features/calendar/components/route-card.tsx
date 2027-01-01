"use client";

import { ChevronRight, Route } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { cityName } from "@/i18n/names";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/format";
import { arrivesAt, departsFrom, legKey, legOf, type GamePlace, type TravelDay } from "../stays";

/**
 * A run away from home at a glance: every city in order (San Francisco → Denver → Chicago → San Francisco),
 * then each travel day with its date. With `onEdit`, a travel day opens its form.
 */
export function RouteCard({
  route,
  homeCity,
  onEdit,
  highlight,
  className,
}: {
  /** The run's travel days, in order (routesOf). */
  route: TravelDay[];
  /** Her home city's English name. */
  homeCity: string;
  onEdit?: (travel: TravelDay) => void;
  /** A travel day to mark, by legKey: the one a form is changing. */
  highlight?: string;
  className?: string;
}) {
  const { locale, t } = useI18n();
  const name = (place: GamePlace | undefined) => cityName(place?.city ?? homeCity, locale);
  const cities = [name(departsFrom(route[0])), ...route.map((leg) => name(arrivesAt(leg)))];
  return (
    <section
      aria-label={t("calendar.route.title")}
      data-route
      className={cn("grid gap-2 rounded-2xl bg-sky-400/[0.07] p-3 ring-1 ring-sky-400/20 ring-inset", className)}
    >
      <p className="flex items-center gap-2 text-sm font-medium text-white/60">
        <Route aria-hidden className="size-4 shrink-0 text-sky-400" />
        {t("calendar.route.title")}
      </p>
      <p data-route-chain className="px-0.5 font-semibold">
        {cities.map((city, i) => (
          <span key={i}>
            {i > 0 && " → "}
            <span className="whitespace-nowrap">{city}</span>
          </span>
        ))}
      </p>
      <ol className="grid gap-0.5">
        {route.map((leg) => {
          const key = legKey(legOf(leg));
          const line = (
            <>
              <span className="w-24 shrink-0 text-white/55 tabular">{formatDay(leg.day, locale)}</span>
              <span className="min-w-0 flex-1">
                {name(departsFrom(leg))} → {name(arrivesAt(leg))}
              </span>
            </>
          );
          const row = cn(
            "flex min-h-10 w-full items-center gap-2 rounded-xl px-2 text-left text-sm",
            highlight === key && "bg-sky-400/15 font-semibold",
          );
          return (
            <li key={key} data-leg={key}>
              {onEdit ? (
                <button
                  type="button"
                  className={cn(row, "transition hover:bg-white/8")}
                  onClick={() => onEdit(leg)}
                  aria-label={`${formatDay(leg.day, locale)}, ${name(departsFrom(leg))} → ${name(arrivesAt(leg))}, ${t("calendar.route.change")}`}
                >
                  {line}
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-white/35" />
                </button>
              ) : (
                <div className={row}>{line}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
