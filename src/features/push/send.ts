/**
 * Sends one notification to one device through its push service (Apple, Google, Mozilla), signed with the app's
 * VAPID keys. The only module that talks to push services.
 */
import "server-only";

import { sendNotification, WebPushError } from "web-push";
import type { PushPayload } from "./payload";

export interface Device {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface Vapid {
  publicKey: string;
  privateKey: string;
  subject: string;
}

/**
 * The app's VAPID keys (`npx web-push generate-vapid-keys`): NEXT_PUBLIC_VAPID_PUBLIC_KEY (the browser subscribes
 * with it) and VAPID_PRIVATE_KEY. The subject is VAPID_SUBJECT, else the site's https address; Apple requires an
 * https or mailto one. Undefined when not set up: then nothing is pushed.
 */
export function vapidKeys(): Vapid | undefined {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return undefined;
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const subject =
    process.env.VAPID_SUBJECT || (site.startsWith("https://") ? site : "mailto:notifications@localhost.invalid");
  return { publicKey, privateKey, subject };
}

export type Outcome = "sent" | "gone" | "failed";

/** Sends it: "gone" when the push service says the device unsubscribed (404, 410), so it can be dropped. */
export async function pushTo(device: Device, payload: PushPayload, keys: Vapid): Promise<Outcome> {
  try {
    await sendNotification(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      JSON.stringify(payload),
      {
        vapidDetails: keys,
        // Breaking news is stale after a few hours; a phone that was off gets the next ones instead.
        TTL: 6 * 3600,
        urgency: payload.tag.startsWith("morning") ? "normal" : "high",
        timeout: 10_000,
      },
    );
    return "sent";
  } catch (error) {
    if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) return "gone";
    console.error("Push: sending failed", error instanceof WebPushError ? `${error.statusCode} ${error.body}` : error);
    return "failed";
  }
}
