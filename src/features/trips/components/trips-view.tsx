"use client";

import {
  BedDouble,
  CalendarRange,
  Check,
  Copy,
  Mail,
  MapPin,
  Pencil,
  Plane,
  PlaneTakeoff,
  Plus,
  Route,
  Trash2,
} from "lucide-react";
import { useCallback, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { useI18n } from "@/i18n/client";
import { cityName } from "@/i18n/names";
import { cn } from "@/lib/cn";
import { formatDay, formatLocalDateTime } from "@/lib/format";
import type { DayForecast } from "@/lib/open-meteo/types";
import { isMarriottHotel, isUnitedFlight } from "@/features/profile/loyalty";
import { ForecastStrip, type TempUnit } from "@/features/weather/components/forecast-strip";
import { deleteTripItem } from "../actions";
import { flightRoute } from "../route";
import type { Flight, Hotel, Trip } from "../types";
import { FlightForm, HotelForm, TripForm } from "./trip-forms";

type Editing =
  | { kind: "trip"; trip?: Trip }
  | { kind: "flight"; trip: Trip; flight?: Flight }
  | { kind: "hotel"; trip: Trip; hotel?: Hotel }
  | null;

function nights(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function TripsView({
  trips,
  weather,
  unit,
  today,
  loyalty = {},
}: {
  trips: Trip[];
  weather: Record<string, DayForecast[]>;
  unit: TempUnit;
  today: string;
  /** Member numbers from the profile, shown on matching flights and hotels. */
  loyalty?: Loyalty;
}) {
  const { t } = useI18n();
  const [editing, setEditing] = useState<Editing>(null);
  const close = useCallback(() => setEditing(null), []);
  const upcoming = trips.filter((trip) => trip.endsOn >= today);
  const past = trips.filter((trip) => trip.endsOn < today).reverse();

  const title =
    editing?.kind === "trip"
      ? editing.trip
        ? t("trips.editTrip")
        : t("trips.addTrip")
      : editing?.kind === "flight"
        ? t("trips.flights")
        : t("trips.hotels");

  return (
    // grid-cols-1 caps the column at the page width, so the scrolling forecast strip cannot widen it.
    <div className="grid grid-cols-1 gap-8">
      <PageHeader
        title={t("trips.title")}
        className="mb-0"
        action={
          <Button onClick={() => setEditing({ kind: "trip" })}>
            <Plus className="size-4" /> {t("trips.addTrip")}
          </Button>
        }
      />

      {trips.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Plane />}
            title={t("trips.noTrips")}
            body={t("trips.noTripsBody")}
            action={
              <Button size="lg" onClick={() => setEditing({ kind: "trip" })}>
                <Plus className="size-5" /> {t("trips.addTrip")}
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          {upcoming.length > 0 && (
            <Section title={t("trips.upcoming")}>
              {upcoming.map((trip) => (
                <TripCard
                  key={trip.id}
                  trip={trip}
                  forecast={weather[trip.id]}
                  unit={unit}
                  loyalty={loyalty}
                  onEdit={setEditing}
                />
              ))}
            </Section>
          )}
          {past.length > 0 && (
            <Section title={t("trips.past")}>
              {past.map((trip) => (
                <TripCard key={trip.id} trip={trip} unit={unit} loyalty={loyalty} onEdit={setEditing} muted />
              ))}
            </Section>
          )}
        </>
      )}

      <Dialog open={editing !== null} onClose={close} title={title}>
        {editing?.kind === "trip" && <TripForm trip={editing.trip} onDone={close} />}
        {editing?.kind === "flight" && (
          <FlightForm
            tripId={editing.trip.id}
            flight={editing.flight}
            defaultDay={editing.trip.startsOn}
            onDone={close}
          />
        )}
        {editing?.kind === "hotel" && (
          <HotelForm tripId={editing.trip.id} trip={editing.trip} hotel={editing.hotel} onDone={close} />
        )}
      </Dialog>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-4">
      <h2 className="text-sm font-semibold tracking-wide text-white/50 uppercase">{title}</h2>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">{children}</div>
    </section>
  );
}

/** "Cancelled" and "From email" next to a flight's or hotel's title. */
function ItemBadges({ item }: { item: Flight | Hotel }) {
  const { t } = useI18n();
  return (
    <>
      {item.cancelled && (
        <span className="rounded-full bg-rose-400/15 px-2 py-0.5 text-xs font-semibold text-rose-400 no-underline">
          {t("trips.cancelled")}
        </span>
      )}
      {item.fromEmail && (
        <span
          className="inline-flex items-center gap-1 rounded-full bg-white/8 px-2 py-0.5 text-xs font-medium text-white/60"
          title={t("trips.fromEmail")}
        >
          <Mail className="size-3" aria-hidden /> {t("trips.fromEmail")}
        </span>
      )}
    </>
  );
}

interface Loyalty {
  united?: string;
  marriott?: string;
}

/** A member number with a copy button, for check-in desks and booking sites. */
function MemberNumber({ program, number }: { program: string; number: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() =>
        navigator.clipboard.writeText(number).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        })
      }
      aria-label={`${program} ${number}: ${t("profile.copy")}`}
      className="flex items-center gap-2 rounded-full bg-white/8 px-3 py-1 transition hover:bg-white/12"
    >
      <span className="text-white/60">{program}</span>
      <span className="font-mono tracking-wider">{number}</span>
      {copied ? <Check className="size-3.5 text-mint-400" /> : <Copy className="size-3.5 text-white/50" />}
    </button>
  );
}

function TripCard({
  trip,
  forecast,
  unit,
  loyalty,
  onEdit,
  muted,
}: {
  trip: Trip;
  forecast?: DayForecast[];
  unit: TempUnit;
  loyalty: Loyalty;
  onEdit: (e: Editing) => void;
  muted?: boolean;
}) {
  const { locale, t } = useI18n();
  const [pending, start] = useTransition();
  const remove = (table: "trips" | "flights" | "hotels", id: string, message?: string) => {
    if (message && !confirm(message)) return;
    start(() => deleteTripItem(table, id));
  };
  const n = nights(trip.startsOn, trip.endsOn);
  const route = flightRoute(trip.flights);

  return (
    <Card className={muted ? "opacity-70" : undefined} aria-busy={pending} data-trip={trip.name}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {/* Trips made from emails are named after their city, which reads in the page's language. */}
          <h3 className="text-2xl font-bold tracking-tight">
            {trip.city && trip.name === trip.city ? cityName(trip.city, locale) : trip.name}
          </h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/60">
            <span className="flex items-center gap-1.5">
              <CalendarRange className="size-4" />
              {formatDay(trip.startsOn, locale)} - {formatDay(trip.endsOn, locale)}
            </span>
            {n > 0 && <span>{t("trips.nights", { n })}</span>}
            {trip.city && (
              <span className="flex items-center gap-1.5">
                <MapPin className="size-4" />
                {cityName(trip.city, locale)}
              </span>
            )}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("trips.editTrip")}
            onClick={() => onEdit({ kind: "trip", trip })}
          >
            <Pencil className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("common.delete")}
            onClick={() => remove("trips", trip.id, t("trips.confirmDelete"))}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>

      {route.length > 0 && (
        <section aria-label={t("trips.route")} data-trip-route className="mt-4 grid gap-1.5 text-sm">
          <p className="flex items-start gap-2 font-semibold">
            <Route aria-hidden className="mt-0.5 size-4 shrink-0 text-sky-400" />
            <span>
              {[route[0].from, ...route.map((leg) => leg.to)].map((c, i) => (
                <span key={i}>
                  {i > 0 && " → "}
                  <span className="whitespace-nowrap">{cityName(c, locale)}</span>
                </span>
              ))}
            </span>
          </p>
          <ol className="grid gap-1 pl-6 text-white/60">
            {route.map((leg, i) => (
              <li key={i} className="flex gap-3">
                <span className="w-24 shrink-0 tabular">{formatDay(leg.day, locale)}</span>
                <span className="min-w-0">
                  <span className="whitespace-nowrap">{cityName(leg.from, locale)}</span> →{" "}
                  <span className="whitespace-nowrap">{cityName(leg.to, locale)}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {forecast && (
        <div className="mt-5">
          <ForecastStrip days={forecast} unit={unit} locale={locale} t={t} />
        </div>
      )}

      <div className="mt-6 grid gap-3">
        {trip.flights.map((f) => {
          const dep = formatLocalDateTime(f.departsAt, locale);
          const arr = f.arrivesAt ? formatLocalDateTime(f.arrivesAt, locale) : undefined;
          return (
            <div
              key={f.id}
              className={cn("rounded-3xl bg-sky-400/[0.07] p-4", f.cancelled && "bg-white/[0.04]")}
              data-flight={f.flightNumber}
              data-cancelled={f.cancelled || undefined}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-sky-400">
                  <PlaneTakeoff className={cn("size-4", f.cancelled && "text-white/40")} />
                  <span className={cn(f.cancelled && "text-white/50 line-through")}>
                    {[f.airline, f.flightNumber].filter(Boolean).join(" ") || t("trips.flights")}
                  </span>
                  <ItemBadges item={f} />
                </span>
                <span className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onEdit({ kind: "flight", trip, flight: f })}
                    aria-label={t("common.edit")}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => remove("flights", f.id)}
                    aria-label={t("common.delete")}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </span>
              </div>
              <div
                className={cn(
                  "mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-3",
                  f.cancelled && "text-white/45 line-through decoration-white/40",
                )}
              >
                <div>
                  <div className="text-2xl font-bold">{f.fromAirport ?? "-"}</div>
                  <div className="text-sm text-white/60">
                    {dep.date} · {dep.time}
                  </div>
                </div>
                <Plane className="size-5 text-white/30" />
                <div className="text-right">
                  <div className="text-2xl font-bold">{f.toAirport ?? "-"}</div>
                  {arr && (
                    <div className="text-sm text-white/60">
                      {arr.date} · {arr.time}
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                {f.confirmation && (
                  <span className="rounded-full bg-white/8 px-3 py-1 font-mono tracking-wider">
                    {t("trips.confirmation")}: {f.confirmation}
                  </span>
                )}
                {loyalty.united && !f.cancelled && isUnitedFlight(f) && (
                  <MemberNumber program="MileagePlus" number={loyalty.united} />
                )}
                {f.flightNumber && !f.cancelled && (
                  <a
                    href={`https://www.flightaware.com/live/flight/${encodeURIComponent(f.flightNumber)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 hover:underline"
                  >
                    {t("trips.trackFlight")}
                  </a>
                )}
              </div>
            </div>
          );
        })}

        {trip.hotels.map((h) => (
          <div
            key={h.id}
            className={cn("rounded-3xl bg-violet-400/[0.07] p-4", h.cancelled && "bg-white/[0.04]")}
            data-hotel={h.name}
            data-cancelled={h.cancelled || undefined}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-violet-400">
                <BedDouble className={cn("size-4", h.cancelled && "text-white/40")} />
                <span className={cn(h.cancelled && "text-white/50")}>{t("trips.hotels")}</span>
                <ItemBadges item={h} />
              </span>
              <span className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onEdit({ kind: "hotel", trip, hotel: h })}
                  aria-label={t("common.edit")}
                >
                  <Pencil className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => remove("hotels", h.id)}
                  aria-label={t("common.delete")}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </span>
            </div>
            <div className={cn("mt-1 text-lg font-semibold", h.cancelled && "text-white/45 line-through")}>
              {h.name}
            </div>
            <div className={cn("mt-1 text-sm text-white/60", h.cancelled && "text-white/40 line-through")}>
              {t("trips.checkIn")} {formatDay(h.checkIn, locale)} · {t("trips.checkOut")}{" "}
              {formatDay(h.checkOut, locale)}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              {h.confirmation && (
                <span className="rounded-full bg-white/8 px-3 py-1 font-mono tracking-wider">
                  {t("trips.confirmation")}: {h.confirmation}
                </span>
              )}
              {loyalty.marriott && !h.cancelled && isMarriottHotel(h) && (
                <MemberNumber program="Bonvoy" number={loyalty.marriott} />
              )}
              {h.address && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${h.name} ${h.address}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 text-violet-400 hover:underline"
                >
                  <MapPin className="size-3.5" /> {t("trips.openMap")}
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => onEdit({ kind: "flight", trip })}>
          <Plus className="size-4" /> {t("trips.addFlight")}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => onEdit({ kind: "hotel", trip })}>
          <Plus className="size-4" /> {t("trips.addHotel")}
        </Button>
      </div>
    </Card>
  );
}
