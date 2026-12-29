"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { locales } from "@/i18n/config";
import { requireUserClient as requireClient } from "@/lib/auth";
import { getTimeZone } from "@/lib/time-zone";
import { testPayload } from "./payload";
import { pushTo, vapidKeys } from "./send";

const subscription = z.object({
  endpoint: z
    .string()
    .url()
    .max(1000)
    .refine((u) => u.startsWith("https://"), "Push endpoints are https"),
  p256dh: z.string().min(20).max(200),
  auth: z.string().min(8).max(100),
});

/**
 * Saves this device's subscription (from PushManager.subscribe) for her, in the page's language (sent by the page:
 * a server action can't read the route's locale) and her time zone.
 */
export async function enablePush(input: { subscription: unknown; locale: string; device?: string }): Promise<void> {
  const sub = subscription.parse(input.subscription);
  const locale = z.enum(locales).parse(input.locale);
  const { supabase } = await requireClient();
  const timeZone = await getTimeZone();
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: sub.endpoint,
    p_p256dh: sub.p256dh,
    p_auth: sub.auth,
    p_locale: locale,
    p_device: input.device?.slice(0, 200) ?? null,
    p_time_zone: timeZone,
  });
  if (error) throw new Error(`Could not turn notifications on: ${error.message}`);
  revalidatePath("/[locale]/profile", "page");
}

/** Forgets this device (after PushManager's unsubscribe). */
export async function disablePush(endpoint: string): Promise<void> {
  const { supabase } = await requireClient();
  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", z.string().max(1000).parse(endpoint));
  if (error) throw new Error(`Could not turn notifications off: ${error.message}`);
  revalidatePath("/[locale]/profile", "page");
}

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const settings = z.object({
  morning: z.boolean(),
  moves: z.boolean(),
  injuries: z.boolean(),
  scoops: z.boolean(),
  morningAt: hhmm,
  quietStart: hhmm,
  quietEnd: hhmm,
});
export type PushSettingsInput = z.infer<typeof settings>;

/** What she wants pushed and when; her time zone comes along from the device. */
export async function savePushSettings(input: PushSettingsInput): Promise<void> {
  const s = settings.parse(input);
  const { user, supabase } = await requireClient();
  const { error } = await supabase.from("push_settings").upsert({
    user_id: user.id,
    morning: s.morning,
    moves: s.moves,
    injuries: s.injuries,
    scoops: s.scoops,
    morning_at: s.morningAt,
    quiet_start: s.quietStart,
    quiet_end: s.quietEnd,
    time_zone: await getTimeZone(),
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Could not save notification settings: ${error.message}`);
  revalidatePath("/[locale]/profile", "page");
}

export type TestResult = "sent" | "none" | "failed" | "tooSoon" | "notSetUp";

/** Sends a test notification to her devices (or just `endpoint`), at most every 20 seconds per device. */
export async function sendTestPush(endpoint?: string): Promise<TestResult> {
  const keys = vapidKeys();
  if (!keys) return "notSetUp";
  const { supabase } = await requireClient();
  let query = supabase.from("push_subscriptions").select("endpoint, p256dh, auth, locale, last_sent_at");
  if (endpoint) query = query.eq("endpoint", endpoint);
  const { data, error } = await query;
  if (error) throw new Error(`Could not read your devices: ${error.message}`);
  if (!data.length) return "none";
  const now = Date.now();
  const due = data.filter((d) => !d.last_sent_at || now - new Date(d.last_sent_at).getTime() > 20_000);
  if (!due.length) return "tooSoon";
  const outcomes = await Promise.all(
    due.map(async (d) => {
      const outcome = await pushTo(d, testPayload(d.locale), keys);
      if (outcome === "gone") await supabase.from("push_subscriptions").delete().eq("endpoint", d.endpoint);
      else
        await supabase
          .from("push_subscriptions")
          .update({ last_sent_at: new Date().toISOString() })
          .eq("endpoint", d.endpoint);
      return outcome;
    }),
  );
  return outcomes.includes("sent") ? "sent" : "failed";
}
