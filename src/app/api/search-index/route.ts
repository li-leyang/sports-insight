import { searchIndex } from "@/features/players/search-index";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { getAllowedUser } from "@/lib/auth";

/**
 * Every current player and team for the search box, in `?locale=` (API routes sit outside the `[locale]`
 * segment). The box loads it after the page shows, so the pages with a search box don't carry about 125 KB
 * of names in their HTML; the browser keeps it a few minutes across pages. Signed-in readers only; the proxy
 * skips API routes.
 */
export async function GET(request: Request) {
  if (!(await getAllowedUser())) return Response.json({ error: "Not signed in" }, { status: 401 });
  const asked = new URL(request.url).searchParams.get("locale") ?? undefined;
  const entries = await searchIndex(hasLocale(asked) ? asked : defaultLocale);
  return Response.json({ entries }, { headers: { "cache-control": "private, max-age=300" } });
}
