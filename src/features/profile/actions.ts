"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { cityFromChinese } from "@/i18n/names";
import { requireUserClient as requireClient } from "@/lib/auth";
import { findPlace } from "@/lib/open-meteo/client";
import { getProfile, type HomeCity } from "./api";
import { MARRIOTT_STATUSES, UNITED_STATUSES } from "./loyalty";

export async function setTemperatureUnit(unit: "C" | "F"): Promise<void> {
  const parsed = z.enum(["C", "F"]).parse(unit);
  const { user, supabase } = await requireClient();
  const { error } = await supabase
    .from("profiles")
    .upsert({ user_id: user.id, temperature_unit: parsed, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Could not save setting: ${error.message}`);
  revalidatePath("/[locale]", "layout");
}

/**
 * Pages that show her profile details: home city (Today, calendar), loyalty numbers (Trips) and the form.
 * The account menu reads the profile on every request, so it needs no refresh. Refreshing only these keeps
 * the cached ESPN data behind every other page warm.
 */
function refreshProfilePages() {
  for (const page of ["/[locale]", "/[locale]/calendar", "/[locale]/trips", "/[locale]/profile"])
    revalidatePath(page, "page");
}

/** Blank fields clear the value. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), schema.nullable());

const detailsSchema = z.object({
  homeCity: z.string().trim().min(1).max(120),
  displayName: optional(z.string().trim().max(100)),
  phone: optional(
    z
      .string()
      .trim()
      .regex(/^\+?[0-9 ()-]{6,24}$/),
  ),
  unitedNumber: optional(
    z
      .string()
      .transform((v) => v.replace(/\s/g, "").toUpperCase())
      .pipe(z.string().regex(/^[A-Z0-9]{4,20}$/)),
  ),
  unitedStatus: optional(z.enum(UNITED_STATUSES)),
  marriottNumber: optional(
    z
      .string()
      .transform((v) => v.replace(/\s/g, ""))
      .pipe(z.string().regex(/^[0-9]{6,20}$/)),
  ),
  marriottStatus: optional(z.enum(MARRIOTT_STATUSES)),
});

export type DetailsField = keyof z.infer<typeof detailsSchema>;
export type DetailsState =
  | { status: "idle" }
  | { status: "saved"; at: number }
  | { status: "invalid"; fields: DetailsField[] }
  /** The city lookup service couldn't be reached; nothing was saved. */
  | { status: "lookupFailed" }
  | { status: "error" };

/** Saves name, phone and loyalty memberships from the profile form. */
export async function saveProfileDetails(_prev: DetailsState, form: FormData): Promise<DetailsState> {
  const parsed = detailsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { status: "invalid", fields: [...new Set(parsed.error.issues.map((i) => i.path[0] as DetailsField))] };
  }
  const d = parsed.data;
  const { user, supabase } = await requireClient();
  const home = await resolveHome(d.homeCity, (await getProfile(user.id)).home);
  if (home === "unavailable") return { status: "lookupFailed" };
  if (!home) return { status: "invalid", fields: ["homeCity"] };
  const { error } = await supabase.from("profiles").upsert({
    user_id: user.id,
    home_city: home.name,
    home_lat: home.lat,
    home_lon: home.lon,
    display_name: d.displayName,
    phone: d.phone,
    united_number: d.unitedNumber,
    // A status without a number means nothing.
    united_status: d.unitedNumber ? d.unitedStatus : null,
    marriott_number: d.marriottNumber,
    marriott_status: d.marriottNumber ? d.marriottStatus : null,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.error(error);
    return { status: "error" };
  }
  refreshProfilePages();
  return { status: "saved", at: Date.now() };
}

/**
 * The city she typed, in English or Chinese, found on the map. Unchanged input keeps the saved place
 * without a lookup. Undefined when no such city exists, "unavailable" when the lookup service can't be reached.
 */
async function resolveHome(input: string, current: HomeCity): Promise<HomeCity | "unavailable" | undefined> {
  const english = cityFromChinese(input) ?? input;
  if (english.toLowerCase() === current.name.toLowerCase()) return current;
  try {
    const place = await findPlace(english);
    return place && { name: place.name, lat: place.lat, lon: place.lon };
  } catch (error) {
    console.error(error);
    return "unavailable";
  }
}

/** Shows or hides one country's holidays on her calendar. */
export async function setHolidays(region: "us" | "cn", show: boolean): Promise<void> {
  const r = z.enum(["us", "cn"]).parse(region);
  const { user, supabase } = await requireClient();
  const value = z.boolean().parse(show);
  const { error } = await supabase.from("profiles").upsert({
    user_id: user.id,
    ...(r === "us" ? { show_us_holidays: value } : { show_cn_holidays: value }),
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Could not save setting: ${error.message}`);
  revalidatePath("/[locale]/calendar", "page");
}

/** The teams whose whole schedules the calendar shows, by ESPN id. */
export async function setCalendarTeams(teamIds: string[]): Promise<void> {
  const ids = z
    .array(z.string().regex(/^\d{1,6}$/))
    .max(30)
    .parse(teamIds);
  const { user, supabase } = await requireClient();
  const { error } = await supabase.from("profiles").upsert({
    user_id: user.id,
    calendar_team_ids: [...new Set(ids)],
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Could not save setting: ${error.message}`);
  revalidatePath("/[locale]/calendar", "page");
}
