import "server-only";

import type { MarriottStatus, TemperatureUnit, UnitedStatus } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export interface Profile {
  myTeamIds: string[];
  temperatureUnit: TemperatureUnit;
  displayName?: string;
  phone?: string;
  united?: { number: string; status?: UnitedStatus };
  marriott?: { number: string; status?: MarriottStatus };
}

const DEFAULT_PROFILE: Profile = { myTeamIds: [], temperatureUnit: "F" };

export async function getProfile(userId: string): Promise<Profile> {
  const supabase = await createClient();
  if (!supabase) return DEFAULT_PROFILE;
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "my_team_ids, temperature_unit, display_name, phone, united_number, united_status, marriott_number, marriott_status",
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load profile: ${error.message}`);
  if (!data) return DEFAULT_PROFILE;
  return {
    myTeamIds: data.my_team_ids,
    temperatureUnit: data.temperature_unit,
    displayName: data.display_name ?? undefined,
    phone: data.phone ?? undefined,
    united: data.united_number ? { number: data.united_number, status: data.united_status ?? undefined } : undefined,
    marriott: data.marriott_number
      ? { number: data.marriott_number, status: data.marriott_status ?? undefined }
      : undefined,
  };
}
