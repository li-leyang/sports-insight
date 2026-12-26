import { BedDouble, PlaneTakeoff } from "lucide-react";
import type { Locale } from "@/i18n/config";
import type { Translate } from "@/i18n/translator";
import { formatLocalDateTime } from "@/lib/format";
import type { Trip } from "@/features/trips/types";

/** Flights leaving today and the hotel she sleeps in tonight. */
export function TravelToday({
  trips,
  today,
  locale,
  t,
}: {
  trips: Trip[];
  today: string;
  locale: Locale;
  t: Translate;
}) {
  const flights = trips.flatMap((trip) => trip.flights.filter((f) => f.departsAt.startsWith(today)));
  const hotels = trips.flatMap((trip) => trip.hotels.filter((h) => h.checkIn <= today && today < h.checkOut));
  if (!flights.length && !hotels.length)
    return <p className="py-6 text-center text-white/45">{t("today.nothingToday")}</p>;
  return (
    <ul className="grid gap-3">
      {flights.map((f) => (
        <li key={f.id} className="flex items-center gap-3 rounded-2xl bg-sky-400/[0.08] p-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-sky-400/15 text-sky-400">
            <PlaneTakeoff className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              {f.fromAirport ?? "?"} → {f.toAirport ?? "?"}
            </span>
            <span className="block truncate text-sm text-white/55">
              {[f.airline, f.flightNumber].filter(Boolean).join(" ")} · {formatLocalDateTime(f.departsAt, locale).time}
            </span>
          </span>
          {f.confirmation && <span className="font-mono text-sm tracking-wider text-white/70">{f.confirmation}</span>}
        </li>
      ))}
      {hotels.map((h) => (
        <li key={h.id} className="flex items-center gap-3 rounded-2xl bg-violet-400/[0.08] p-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-violet-400/15 text-violet-400">
            <BedDouble className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-white/50">{t("today.hotelTonight")}</span>
            <span className="block truncate font-semibold">{h.name}</span>
          </span>
          {h.confirmation && <span className="font-mono text-sm tracking-wider text-white/70">{h.confirmation}</span>}
        </li>
      ))}
    </ul>
  );
}
