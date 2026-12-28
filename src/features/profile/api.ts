import "server-only";

import type { MarriottStatus, TemperatureUnit, UnitedStatus } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

/** Where she lives. Games near it need no travel. */
export interface HomeCity {
  /** English name, e.g. "San Francisco". */
  name: string;
  lat: number;
  lon: number;
}

export const DEFAULT_HOME: HomeCity = { name: "San Francisco", lat: 37.77493, lon: -122.41942 };

export interface Profile {
  temperatureUnit: TemperatureUnit;
  home: HomeCity;
  holidays: { us: boolean; cn: boolean };
  /** Teams whose whole schedules the calendar shows (ESPN ids); none by default. */
  calendarTeams: string[];
  displayName?: string;
  phone?: string;
  united?: { number: string; status?: UnitedStatus };
  marriott?: { number: string; status?: MarriottStatus };
}

const DEFAULT_PROFILE: Profile = {
  temperatureUnit: "F",
  home: DEFAULT_HOME,
  holidays: { us: true, cn: true },
  calendarTeams: [],
};

/** The Chinese site always shows Celsius, as Chinese readers expect; English follows her setting. */
export function temperatureUnitFor(profile: Profile, locale: "en" | "zh"): TemperatureUnit {
  return locale === "zh" ? "C" : profile.temperatureUnit;
}

export async function getProfile(userId: string): Promise<Profile> {
  const supabase = await createClient();
  if (!supabase) return DEFAULT_PROFILE;
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "temperature_unit, home_city, home_lat, home_lon, show_us_holidays, show_cn_holidays, calendar_team_ids, display_name, phone, united_number, united_status, marriott_number, marriott_status",
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load profile: ${error.message}`);
  if (!data) return DEFAULT_PROFILE;
  return {
    temperatureUnit: data.temperature_unit,
    home: { name: data.home_city, lat: data.home_lat, lon: data.home_lon },
    holidays: { us: data.show_us_holidays, cn: data.show_cn_holidays },
    calendarTeams: data.calendar_team_ids,
    displayName: data.display_name ?? undefined,
    phone: data.phone ?? undefined,
    united: data.united_number ? { number: data.united_number, status: data.united_status ?? undefined } : undefined,
    marriott: data.marriott_number
      ? { number: data.marriott_number, status: data.marriott_status ?? undefined }
      : undefined,
  };
}
