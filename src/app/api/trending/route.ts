import { getTrending } from "@/features/trending/api";
import { ALERT_PLATFORMS } from "@/features/trending/platforms";
import { getAllowedUser } from "@/lib/auth";

export interface TrendingAlertItem {
  key: string;
  platform: string;
  title: string;
}

/**
 * The NBA entries on the general hot lists right now, for the in-app alert. Signed-in readers only; the proxy
 * skips API routes, so the check is here.
 */
export async function GET() {
  if (!(await getAllowedUser())) return Response.json({ error: "Not signed in" }, { status: 401 });
  const lists = await getTrending(ALERT_PLATFORMS);
  const items: TrendingAlertItem[] = lists.flatMap((l) =>
    l.items.map((i) => ({ key: i.key, platform: l.platform, title: i.title })),
  );
  return Response.json({ items }, { headers: { "cache-control": "private, no-store" } });
}
