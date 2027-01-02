/**
 * The trends' digest as the news job last stored it (brief_state "trend-digest", src/features/brief/trend-job.ts),
 * for the Trending page: a read of one row, never a hot list or a model.
 */
import "server-only";

import { z } from "zod";
import { siteZhNames } from "@/i18n/site-zh-names";
import { createClient } from "@/lib/supabase/server";
import type { StoredDigest } from "./digest";
import { PLATFORMS, type PlatformId } from "./platforms";

const platform = z.enum(Object.keys(PLATFORMS) as [PlatformId, ...PlatformId[]]);
const topic = z.enum(["trade", "move", "injury", "record", "game", "controversy", "award", "other"]);

const digest = z.object({
  at: z.string(),
  trends: z.array(
    z.object({
      id: z.string(),
      anchor: z.string().optional(),
      topic,
      tone: z.enum(["news", "commentary", "chatter", "plain"]),
      score: z.number(),
      low: z.boolean(),
      top: z.boolean(),
      entries: z
        .array(
          z.object({
            platform,
            key: z.string(),
            rank: z.number(),
            title: z.string(),
            url: z.string(),
            heat: z.number().optional(),
            heatPlus: z.boolean().optional(),
          }),
        )
        .min(1),
      players: z.array(z.string()),
      teams: z.array(z.string()),
      summary: z.object({ zh: z.string(), en: z.string(), model: z.string(), at: z.string() }).optional(),
      unclear: z.boolean().optional(),
    }),
  ),
});

/** The stored digest, or undefined before the first scheduled run (or when it can't be read, which is logged). */
export async function storedDigest(): Promise<StoredDigest | undefined> {
  const db = await createClient();
  if (!db) return undefined;
  const { data, error } = await db.from("brief_state").select("value").eq("key", "trend-digest").maybeSingle();
  if (error) {
    console.error("Trending: reading the digest failed", error);
    return undefined;
  }
  if (!data) return undefined;
  const parsed = digest.safeParse(data.value);
  if (!parsed.success) {
    console.error("Trending: the stored digest changed shape", parsed.error.message);
    return undefined;
  }
  // Summaries written before the safety net (or a name the model left in English) get the site's names here.
  return {
    ...parsed.data,
    trends: parsed.data.trends.map((t) =>
      t.summary ? { ...t, summary: { ...t.summary, zh: siteZhNames(t.summary.zh, t) } } : t,
    ),
  };
}
