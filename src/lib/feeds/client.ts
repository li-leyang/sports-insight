/**
 * RSS 2.0 and Atom feeds (news sites, podcasts, YouTube channels): the only module that reads them. Each feed is
 * parsed, validated with zod and mapped to plain entries; a feed that fails, times out or changes shape throws.
 */
import "server-only";

import { feedEntries, type Feed } from "./parse";

export type { Feed, FeedEntry } from "./parse";

/** A plain name: no browser disguise, nothing about the reader. */
const USER_AGENT = "sports-insight-brief/1.0";

/** What the last read said about the feed, so an unchanged one is not downloaded again. */
export interface FeedCache {
  etag?: string;
  lastModified?: string;
}

/** The feed, or `unchanged` when the server says it hasn't changed since `cache`. */
export async function readFeed(
  url: string,
  cache: FeedCache = {},
  timeoutMs = 15_000,
): Promise<{ unchanged: true; cache: FeedCache } | { unchanged: false; feed: Feed; cache: FeedCache }> {
  const res = await withRetry(() =>
    fetch(url, {
      headers: {
        "user-agent": USER_AGENT,
        accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8",
        ...(cache.etag && { "if-none-match": cache.etag }),
        ...(cache.lastModified && { "if-modified-since": cache.lastModified }),
      },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    }),
  );
  if (res.status === 304) return { unchanged: true, cache };
  if (!res.ok) throw new Error(`Feed request failed (${res.status}): ${url}`);
  const next: FeedCache = {
    etag: res.headers.get("etag") ?? undefined,
    lastModified: res.headers.get("last-modified") ?? undefined,
  };
  return { unchanged: false, feed: feedEntries(await res.text(), url), cache: next };
}

/** Pauses before trying again after a server error: YouTube's feeds answer 503 now and then, for a few seconds. */
const RETRY_DELAYS_MS = [1_500, 4_000];

/** Up to two more tries, a little later each time, for a server error; then the answer stands. */
async function withRetry(request: () => Promise<Response>): Promise<Response> {
  for (const delay of RETRY_DELAYS_MS) {
    const res = await request();
    if (res.status < 500) return res;
    void res.body?.cancel();
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  return request();
}
