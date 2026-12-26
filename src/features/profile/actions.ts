"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import teams from "../../../data/teams.json";
import { requireUserClient as requireClient } from "@/lib/auth";
import { getProfile } from "./api";
import { MARRIOTT_STATUSES, UNITED_STATUSES } from "./loyalty";

const teamId = z.string().refine((id) => id in teams, "unknown team");

/** Adds or removes a team from the teams she covers. */
export async function toggleMyTeam(id: string): Promise<void> {
  const parsed = teamId.parse(id);
  const { user, supabase } = await requireClient();
  const profile = await getProfile(user.id);
  const next = profile.myTeamIds.includes(parsed)
    ? profile.myTeamIds.filter((t) => t !== parsed)
    : [...profile.myTeamIds, parsed];
  const { error } = await supabase
    .from("profiles")
    .upsert({ user_id: user.id, my_team_ids: next, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Could not save teams: ${error.message}`);
  revalidatePath("/[locale]", "layout");
}

export async function setTemperatureUnit(unit: "C" | "F"): Promise<void> {
  const parsed = z.enum(["C", "F"]).parse(unit);
  const { user, supabase } = await requireClient();
  const { error } = await supabase
    .from("profiles")
    .upsert({ user_id: user.id, temperature_unit: parsed, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Could not save setting: ${error.message}`);
  revalidatePath("/[locale]", "layout");
}

/** Blank fields clear the value. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), schema.nullable());

const detailsSchema = z.object({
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
  | { status: "error" };

/** Saves name, phone and loyalty memberships from the profile form. */
export async function saveProfileDetails(_prev: DetailsState, form: FormData): Promise<DetailsState> {
  const parsed = detailsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { status: "invalid", fields: [...new Set(parsed.error.issues.map((i) => i.path[0] as DetailsField))] };
  }
  const d = parsed.data;
  const { user, supabase } = await requireClient();
  const { error } = await supabase.from("profiles").upsert({
    user_id: user.id,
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
  revalidatePath("/[locale]", "layout");
  return { status: "saved", at: Date.now() };
}
