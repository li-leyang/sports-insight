import "server-only";

import { cookies } from "next/headers";
import { connection } from "next/server";
import { dateTimeFormat } from "@/lib/intl";

const TZ_COOKIE = "si-tz";
const FALLBACK = "America/New_York";

/**
 * Her device's time zone, saved by <TimeZoneSync>.
 * Also marks the render as request-time, so callers may read the clock (`new Date()`) afterwards.
 */
export async function getTimeZone(): Promise<string> {
  await connection();
  const value = (await cookies()).get(TZ_COOKIE)?.value;
  if (value) {
    try {
      dateTimeFormat("en-US", { timeZone: value });
      return value;
    } catch {
      // Ignore an invalid cookie value.
    }
  }
  return FALLBACK;
}
