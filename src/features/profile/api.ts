import "server-only";

import type { TemperatureUnit } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export interface Profile {
  myTeamIds: string[];
  temperatureUnit: TemperatureUnit;
}

const DEFAULT_PROFILE: Profile = { myTeamIds: [], temperatureUnit: "F" };

export async function getProfile(userId: string): Promise<Profile> {
  const supabase = await createClient();
  if (!supabase) return DEFAULT_PROFILE;
  const { data, error } = await supabase
    .from("profiles")
    .select("my_team_ids, temperature_unit")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load profile: ${error.message}`);
  return data ? { myTeamIds: data.my_team_ids, temperatureUnit: data.temperature_unit } : DEFAULT_PROFILE;
}
