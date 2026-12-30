import "server-only";

import { timingSafeEqual } from "node:crypto";

/**
 * Whether a request comes from the site's schedules: Vercel Schedules (vercel.json) and the GitHub Actions
 * fallback send `Authorization: Bearer <CRON_SECRET>`. Always false when CRON_SECRET isn't set.
 */
export function isScheduled(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const want = Buffer.from(`Bearer ${secret}`);
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  return got.length === want.length && timingSafeEqual(got, want);
}
