import { leagueTodayFetched, scoreRows } from "@/features/today/scoreboard";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { getMessages } from "@/i18n/messages";
import { createTranslator } from "@/i18n/translator";
import { getAllowedUser } from "@/lib/auth";
import { getTimeZone } from "@/lib/time-zone";

/**
 * Today's games in the reader's time zone, in `?locale=` (API routes sit outside the `[locale]` segment), for
 * the Today page to keep live scores current. Signed-in readers only; the proxy skips API routes.
 */
export async function GET(request: Request) {
  if (!(await getAllowedUser())) return Response.json({ error: "Not signed in" }, { status: 401 });
  const asked = new URL(request.url).searchParams.get("locale") ?? undefined;
  const locale = hasLocale(asked) ? asked : defaultLocale;
  const timeZone = await getTimeZone();
  const board = await leagueTodayFetched(timeZone);
  const rows = scoreRows(board.data, timeZone, locale, createTranslator(getMessages(locale)));
  return Response.json({ rows, fetchedAt: board.fetchedAt }, { headers: { "cache-control": "private, no-store" } });
}
