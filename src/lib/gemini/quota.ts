/**
 * When the Gemini API says to come back after a quota error. Pure (no client, no key), shared by the pregame
 * prep (src/features/prep/writers/gemini.ts) and the takes job (scripts/digest-takes.mts); unit tested in
 * tests/unit/prep-writers.test.ts.
 */

/**
 * When a quota error says to come back: its retry delay, or for a daily quota midnight Pacific time (when the
 * Gemini API resets them), else in a minute.
 */
export function retryAt(message: string, now: number): string {
  let details: { "@type"?: string; retryDelay?: string; violations?: { quotaId?: string }[] }[] = [];
  try {
    details = JSON.parse(message.slice(message.indexOf("{"))).error?.details ?? [];
  } catch {
    // Not the API's JSON: use the default.
  }
  const daily = details.some((d) => d.violations?.some((v) => /PerDay/i.test(v.quotaId ?? "")));
  if (daily) return nextPacificMidnight(now).toISOString();
  const delay = details.find((d) => d.retryDelay)?.retryDelay?.match(/^([\d.]+)s$/)?.[1];
  return new Date(now + (delay ? Math.ceil(Number(delay)) * 1000 : 60_000)).toISOString();
}

/** The next midnight in Los Angeles. */
export function nextPacificMidnight(now: number): Date {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      hourCycle: "h23",
    })
      .formatToParts(new Date(now))
      .map((p) => [p.type, Number(p.value)]),
  );
  const elapsed = ((parts.hour * 60 + parts.minute) * 60 + parts.second) * 1000 + (now % 1000);
  return new Date(now - elapsed + 24 * 3_600_000);
}
