import "server-only";

import { createClient } from "@/lib/supabase/server";
import { DEFAULT_SETTINGS, type PushSettings } from "./select";

export interface PushState {
  /** The key browsers subscribe with; undefined when the site has no VAPID keys (then the controls say so). */
  publicKey?: string;
  settings: PushSettings;
  /** Her devices with notifications on: their push addresses (to tell this one apart) and names. */
  devices: { endpoint: string; device?: string }[];
}

const hhmm = (t: string) => t.slice(0, 5);

/** Her notification settings and devices, for the controls on Today and the profile. */
export async function getPushState(): Promise<PushState> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || undefined;
  const supabase = await createClient();
  if (!supabase) return { publicKey, settings: DEFAULT_SETTINGS, devices: [] };
  const [settings, devices] = await Promise.all([
    supabase
      .from("push_settings")
      .select("morning, moves, injuries, scoops, morning_at, quiet_start, quiet_end, time_zone")
      .maybeSingle(),
    supabase.from("push_subscriptions").select("endpoint, device").order("created_at"),
  ]);
  // Before migration 0016 (or on any error) the controls show the defaults and no devices.
  const s = settings.data;
  return {
    publicKey,
    settings: s
      ? {
          morning: s.morning,
          moves: s.moves,
          injuries: s.injuries,
          scoops: s.scoops,
          morningAt: hhmm(s.morning_at),
          quietStart: hhmm(s.quiet_start),
          quietEnd: hhmm(s.quiet_end),
          timeZone: s.time_zone,
        }
      : DEFAULT_SETTINGS,
    devices: (devices.data ?? []).map((d) => ({ endpoint: d.endpoint, device: d.device ?? undefined })),
  };
}
