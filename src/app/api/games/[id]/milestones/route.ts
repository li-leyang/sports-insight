import { dayIn } from "@/features/calendar/model";
import { gameMilestones } from "@/features/milestones/api";
import { todayStrip } from "@/features/milestones/today-strip";
import { hasLocale } from "@/i18n/config";
import { getMessages } from "@/i18n/messages";
import { createTranslator } from "@/i18n/translator";
import { getAllowedUser } from "@/lib/auth";
import { getGame } from "@/lib/espn/client";
import { getTimeZone } from "@/lib/time-zone";

/**
 * A cold read is both rosters' careers and every earlier season's game log from ESPN: seconds when ESPN is quick.
 * Past this it gives up; what it read by then stays in the shared cache for the next try.
 */
export const maxDuration = 60;

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/**
 * Today's milestone strip for a game (src/features/milestones/today-strip.ts), in `?locale=`. Asked for by the
 * strip once Today is in the browser, so Today's own response never waits on ESPN's players' numbers, however
 * slow they are; the strip says they are still being read meanwhile. Signed-in, allowlisted readers only (the
 * proxy skips API routes, so the check is here).
 */
export async function GET(request: Request, { params }: RouteContext<"/api/games/[id]/milestones">) {
  const [{ id }, user] = await Promise.all([params, getAllowedUser()]);
  if (!user) return json({ error: "not_signed_in" }, 401);
  if (!/^\d{1,20}$/.test(id)) return json({ error: "not_found" }, 404);
  const asked = new URL(request.url).searchParams.get("locale") ?? undefined;
  const locale = hasLocale(asked) ? asked : "en";
  try {
    const [game, timeZone] = await Promise.all([getGame(id), getTimeZone()]);
    if (!game) return json({ error: "not_found" }, 404);
    const data = await gameMilestones(game, dayIn(new Date().toISOString(), timeZone));
    return json(todayStrip(data, locale, createTranslator(getMessages(locale)), timeZone));
  } catch (error) {
    console.error(`Milestones for ${id} failed`, error);
    return json({ error: "espn" }, 502);
  }
}
