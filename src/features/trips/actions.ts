"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUserClient } from "@/lib/auth";

/** Trips show on the Trips page and on Today (travel today); other pages keep their cached data. */
function refreshTripPages() {
  revalidatePath("/[locale]", "page");
  revalidatePath("/[locale]/trips", "page");
}

export type FormState = { ok: boolean; error?: boolean };

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const dateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);
const id = z.uuid();

function fields(form: FormData, names: string[]) {
  return Object.fromEntries(names.map((n) => [n, form.get(n) ?? ""]));
}

function done(): FormState {
  refreshTripPages();
  return { ok: true };
}

const tripSchema = z
  .object({
    id: z.union([id, z.literal("")]),
    name: z.string().trim().min(1).max(200),
    city: text(120),
    starts_on: day,
    ends_on: day,
  })
  .refine((t) => t.ends_on >= t.starts_on);

export async function saveTrip(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = tripSchema.safeParse(fields(form, ["id", "name", "city", "starts_on", "ends_on"]));
  if (!parsed.success) return { ok: false, error: true };
  const { supabase } = await requireUserClient();
  const { id: tripId, ...values } = parsed.data;
  const { error } = tripId
    ? await supabase.from("trips").update(values).eq("id", tripId)
    : await supabase.from("trips").insert(values);
  return error ? { ok: false, error: true } : done();
}

// No "arrives after departs" check: both are local times, so a westbound flight can land "earlier".
const flightSchema = z.object({
  id: z.union([id, z.literal("")]),
  trip_id: id,
  airline: text(80),
  flight_number: text(20).transform((v) => v?.toUpperCase().replace(/\s+/g, "") ?? null),
  from_airport: text(80),
  to_airport: text(80),
  departs_at: dateTime,
  arrives_at: z.union([dateTime, z.literal("")]).transform((v) => v || null),
  confirmation: text(40).transform((v) => v?.toUpperCase() ?? null),
});

export async function saveFlight(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = flightSchema.safeParse(
    fields(form, [
      "id",
      "trip_id",
      "airline",
      "flight_number",
      "from_airport",
      "to_airport",
      "departs_at",
      "arrives_at",
      "confirmation",
    ]),
  );
  if (!parsed.success) return { ok: false, error: true };
  const { supabase } = await requireUserClient();
  const { id: flightId, ...values } = parsed.data;
  const { error } = flightId
    ? await supabase.from("flights").update(values).eq("id", flightId)
    : await supabase.from("flights").insert(values);
  return error ? { ok: false, error: true } : done();
}

const hotelSchema = z
  .object({
    id: z.union([id, z.literal("")]),
    trip_id: id,
    name: z.string().trim().min(1).max(200),
    address: text(300),
    check_in: day,
    check_out: day,
    confirmation: text(40),
  })
  .refine((h) => h.check_out >= h.check_in);

export async function saveHotel(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = hotelSchema.safeParse(
    fields(form, ["id", "trip_id", "name", "address", "check_in", "check_out", "confirmation"]),
  );
  if (!parsed.success) return { ok: false, error: true };
  const { supabase } = await requireUserClient();
  const { id: hotelId, ...values } = parsed.data;
  const { error } = hotelId
    ? await supabase.from("hotels").update(values).eq("id", hotelId)
    : await supabase.from("hotels").insert(values);
  return error ? { ok: false, error: true } : done();
}

export async function deleteTripItem(table: "trips" | "flights" | "hotels", itemId: string): Promise<void> {
  const target = z.enum(["trips", "flights", "hotels"]).parse(table);
  const { supabase } = await requireUserClient();
  const { error } = await supabase.from(target).delete().eq("id", id.parse(itemId));
  if (error) throw new Error(`Could not delete: ${error.message}`);
  refreshTripPages();
}
