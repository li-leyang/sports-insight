"use client";

import { useActionState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { saveFlight, saveHotel, saveTrip, type FormState } from "../actions";
import type { Flight, Hotel, Trip } from "../types";

function useSave(action: (prev: FormState, form: FormData) => Promise<FormState>, onDone: () => void) {
  const [state, run, pending] = useActionState<FormState, FormData>(action, { ok: false });
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  return { state, run, pending };
}

function Footer({ pending, error }: { pending: boolean; error?: boolean }) {
  const { t } = useI18n();
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {t("common.somethingWrongBody")}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t("common.loading") : t("common.save")}
      </Button>
    </>
  );
}

export function TripForm({ trip, onDone }: { trip?: Trip; onDone: () => void }) {
  const { t } = useI18n();
  const { state, run, pending } = useSave(saveTrip, onDone);
  return (
    <form action={run} className="grid gap-5">
      <input type="hidden" name="id" value={trip?.id ?? ""} />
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
          <Input type="date" name="starts_on" required defaultValue={trip?.startsOn} />
        </Field>
        <Field label={t("trips.endDate")}>
          <Input type="date" name="ends_on" required defaultValue={trip?.endsOn} />
        </Field>
      </div>
      <Footer pending={pending} error={state.error} />
    </form>
  );
}

export function FlightForm({
  tripId,
  flight,
  defaultDay,
  onDone,
}: {
  tripId: string;
  flight?: Flight;
  defaultDay: string;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const { state, run, pending } = useSave(saveFlight, onDone);
  return (
    <form action={run} className="grid gap-5">
      <input type="hidden" name="id" value={flight?.id ?? ""} />
      <input type="hidden" name="trip_id" value={tripId} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("trips.airline")}>
          <Input name="airline" maxLength={80} defaultValue={flight?.airline} placeholder="Delta" />
        </Field>
        <Field label={t("trips.flightNumber")}>
          <Input
            name="flight_number"
            maxLength={20}
            defaultValue={flight?.flightNumber}
            placeholder="DL 1234"
            autoCapitalize="characters"
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("trips.from")}>
          <Input
            name="from_airport"
            maxLength={80}
            defaultValue={flight?.fromAirport}
            placeholder="LAX"
            autoCapitalize="characters"
          />
        </Field>
        <Field label={t("trips.to")}>
          <Input
            name="to_airport"
            maxLength={80}
            defaultValue={flight?.toAirport}
            placeholder="SFO"
            autoCapitalize="characters"
          />
        </Field>
      </div>
      <Field label={t("trips.departs")}>
        <Input
          type="datetime-local"
          name="departs_at"
          required
          defaultValue={flight?.departsAt ?? `${defaultDay}T09:00`}
        />
      </Field>
      <Field label={t("trips.arrives")} hint={t("common.optional")}>
        <Input type="datetime-local" name="arrives_at" defaultValue={flight?.arrivesAt} />
      </Field>
      <Field label={t("trips.confirmation")} hint={t("common.optional")}>
        <Input name="confirmation" maxLength={40} defaultValue={flight?.confirmation} autoCapitalize="characters" />
      </Field>
      <Footer pending={pending} error={state.error} />
    </form>
  );
}

export function HotelForm({
  tripId,
  hotel,
  trip,
  onDone,
}: {
  tripId: string;
  hotel?: Hotel;
  trip: Trip;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const { state, run, pending } = useSave(saveHotel, onDone);
  return (
    <form action={run} className="grid gap-5">
      <input type="hidden" name="id" value={hotel?.id ?? ""} />
      <input type="hidden" name="trip_id" value={tripId} />
      <Field label={t("trips.hotelName")}>
        <Input name="name" required maxLength={200} defaultValue={hotel?.name} />
      </Field>
      <Field label={t("trips.address")} hint={t("common.optional")}>
        <Input name="address" maxLength={300} defaultValue={hotel?.address} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("trips.checkIn")}>
          <Input type="date" name="check_in" required defaultValue={hotel?.checkIn ?? trip.startsOn} />
        </Field>
        <Field label={t("trips.checkOut")}>
          <Input type="date" name="check_out" required defaultValue={hotel?.checkOut ?? trip.endsOn} />
        </Field>
      </div>
      <Field label={t("trips.confirmation")} hint={t("common.optional")}>
        <Input name="confirmation" maxLength={40} defaultValue={hotel?.confirmation} />
      </Field>
      <Footer pending={pending} error={state.error} />
    </form>
  );
}
