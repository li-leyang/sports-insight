"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import teams from "../../../data/teams.json";
import { requireUserClient as requireClient } from "@/lib/auth";
import { getProfile } from "./api";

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
