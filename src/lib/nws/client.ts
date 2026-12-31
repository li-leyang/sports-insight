/**
 * US National Weather Service adapter (free, no key): official watches and warnings in effect at a point.
 * Only covers the United States; elsewhere it returns no alerts. https://www.weather.gov/documentation/services-web-api
 */
import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";

// The end-to-end tests point this at a stand-in (tests/e2e/mock-ai.mjs) with alerts they script.
const ALERTS = process.env.NWS_ALERTS_URL || "https://api.weather.gov/alerts/active";

export interface OfficialAlert {
  id: string;
  /** NWS event name, e.g. "Winter Storm Warning". */
  event: string;
  severity: "Extreme" | "Severe" | "Moderate";
  headline?: string;
  /** ISO times; `ends` falls back to when the message expires. */
  starts: string;
  ends?: string;
}

const rawAlerts = z.object({
  features: z.array(
    z.object({
      properties: z.object({
        id: z.string(),
        event: z.string(),
        severity: z.string(),
        status: z.string(),
        headline: z.string().nullish(),
        effective: z.string(),
        onset: z.string().nullish(),
        ends: z.string().nullish(),
        expires: z.string().nullish(),
      }),
    }),
  ),
});

function mapAlerts(raw: z.infer<typeof rawAlerts>): OfficialAlert[] {
  return raw.features.flatMap(({ properties: p }) =>
    p.status === "Actual" && (p.severity === "Extreme" || p.severity === "Severe" || p.severity === "Moderate")
      ? [
          {
            id: p.id,
            event: p.event,
            severity: p.severity,
            headline: p.headline ?? undefined,
            starts: p.onset ?? p.effective,
            ends: p.ends ?? p.expires ?? undefined,
          },
        ]
      : [],
  );
}

/** Watches and warnings in effect at a point. Outside the US, or when the service is down, none. */
export async function getOfficialAlerts(lat: number, lon: number): Promise<OfficialAlert[]> {
  "use cache: remote";
  cacheLife("minutes");
  const point = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  cacheTag(`nws:${point}`);
  try {
    const res = await fetch(`${ALERTS}?point=${point}`, {
      // The service asks every client to identify itself; a generic app name, no personal details.
      headers: { "User-Agent": "NBA-Journalist-Insight/1.0", Accept: "application/geo+json" },
      // Alerts are extra on the calendar, so a slow service gives up rather than hold the page.
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return []; // 400 for points outside the US
    return mapAlerts(rawAlerts.parse(await res.json()));
  } catch {
    return [];
  }
}
