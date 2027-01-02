import { z } from "zod";
import { READ_BATCH } from "@/features/notifications/read-store";
import { getAllowedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const body = z.object({ keys: z.array(z.string().min(1).max(300)).max(READ_BATCH) });

/**
 * The keys among those posted that she has read, on any device, for the bell's dots. A route rather than a
 * server action: server actions run one at a time, and the badge shouldn't wait behind a slow one on the page.
 * Signed-in readers only; the proxy skips API routes, so the check is here.
 */
export async function POST(request: Request) {
  if (!(await getAllowedUser())) return Response.json({ error: "Not signed in" }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => undefined));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  if (!parsed.data.keys.length) return Response.json({ read: [] });
  const supabase = await createClient();
  if (!supabase) return Response.json({ error: "Not configured" }, { status: 503 });
  const { data, error } = await supabase.from("notification_reads").select("key").in("key", parsed.data.keys);
  // Optional (src/lib/supabase/optional.ts): the bell shows the items unread (read-store.ts) and the page is
  // unaffected, so it is logged here rather than failing anything else.
  if (error) {
    console.error("Reading notification_reads failed; the bell shows them unread", error);
    return Response.json({ error: "Could not read notifications" }, { status: 502 });
  }
  return Response.json({ read: data.map((r) => r.key) }, { headers: { "cache-control": "private, no-store" } });
}
