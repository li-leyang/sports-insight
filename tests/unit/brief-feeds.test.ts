import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFeed } from "@/lib/feeds/client";
import { durationSeconds, feedEntries, plainText } from "@/lib/feeds/parse";

// Trimmed copies of the real feeds, read on 28 December 2026.
const fixture = (name: string) => readFileSync(`tests/fixtures/brief/${name}`, "utf8");

describe("feedEntries", () => {
  it("reads an RSS news feed: title, link, author, categories and the post's html", () => {
    const feed = feedEntries(fixture("hoopsrumors.xml"), "hoopsrumors");
    expect(feed.title).toBe("Hoops Rumors");
    expect(feed.entries).toHaveLength(4);
    expect(feed.entries[0]).toMatchObject({
      id: "https://www.hoopsrumors.com/?p=503441",
      title: "Damian Lillard Upgraded To Questionable For Tuesday",
      url: "https://www.hoopsrumors.com/2026/12/damian-lillard-upgraded-to-questionable-for-tuesday.html",
      published: "2026-12-29T04:58:25.000Z",
      author: "Luke Adams",
      categories: ["Newsstand", "Portland Trail Blazers", "Damian Lillard"],
    });
    expect(feed.entries[0].summary).toMatch(/^After missing over a month due to what the team has called “right calf/);
    expect(feed.entries[0].html).toContain("<strong>");
  });

  it("keeps a paywalled feed's title and dek, nothing more", () => {
    const [entry] = feedEntries(fixture("athletic.xml"), "athletic").entries.slice(1);
    expect(entry.title).toBe(
      "DeMar DeRozan, Nuggets agree to part ways after less than half a season together: Sources",
    );
    expect(entry.summary).toMatch(/^The 18-year NBA veteran/);
  });

  it("reads a podcast: the episode's audio and its length", () => {
    const feed = feedEntries(fixture("podcast.xml"), "zach-lowe");
    expect(feed.title).toBe("The Zach Lowe Show");
    expect(feed.entries[0]).toMatchObject({
      title: "Knicks Extend KAT. Nuggets Finding Their Spark and Unsung Heroes/Villains of the NBA.",
      audio: "https://pdst.fm/e/traffic.megaphone.fm/GLT9162129874.mp3",
      published: "2026-12-28T18:04:00.000Z",
      durationSeconds: 5354,
    });
  });

  it("reads a YouTube channel's Atom feed", () => {
    const feed = feedEntries(fixture("youtube.xml"), "yt");
    expect(feed.entries).toHaveLength(2);
    expect(feed.entries[1]).toMatchObject({
      id: "yt:video:A9k3CQ9YMgA",
      url: "https://www.youtube.com/watch?v=A9k3CQ9YMgA",
      published: "2026-12-12T18:05:38.000Z",
    });
  });

  it("fails loudly when a feed is not a feed", () => {
    expect(() => feedEntries("<html><body>Just a moment...</body></html>", "cbs")).toThrow();
    expect(() => feedEntries("not xml at all <", "cbs")).toThrow();
  });
});

describe("plainText and durationSeconds", () => {
  it("strips tags and decodes entities", () => {
    expect(plainText("<p>The <strong>Nuggets</strong> &amp; DeRozan&#8217;s camp</p><script>x()</script>")).toBe(
      "The Nuggets & DeRozan’s camp",
    );
  });

  it("reads seconds, mm:ss and hh:mm:ss", () => {
    expect(durationSeconds("5354")).toBe(5354);
    expect(durationSeconds("53:10")).toBe(3190);
    expect(durationSeconds("1:29:14")).toBe(5354);
    expect(durationSeconds("soon")).toBeUndefined();
    expect(durationSeconds()).toBeUndefined();
  });
});

describe("readFeed", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks with the last ETag and takes a 304 as unchanged", async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 304 }));
    vi.stubGlobal("fetch", fetch);
    const result = await readFeed("https://example.com/feed", { etag: '"abc"' });
    expect(result.unchanged).toBe(true);
    const init = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.headers).toMatchObject({ "if-none-match": '"abc"', "user-agent": "sports-insight-brief/1.0" });
  });

  it("tries again after a server error, then reports the feed and its new ETag", async () => {
    vi.useFakeTimers();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("busy", { status: 503 }))
      .mockResolvedValueOnce(new Response(fixture("realgm.xml"), { headers: { etag: '"next"' } }));
    vi.stubGlobal("fetch", fetch);
    const pending = readFeed("https://example.com/feed");
    await vi.advanceTimersByTimeAsync(2000);
    const result = await pending;
    vi.useRealTimers();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(result.unchanged).toBe(false);
    if (!result.unchanged) {
      expect(result.cache.etag).toBe('"next"');
      expect(result.feed.entries[0].title).toBe("Stephen Curry Day-To-Day With Bone Bruise In Right Knee");
    }
  });

  it("gives up after three server errors", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(async () => new Response("busy", { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    const pending = readFeed("https://example.com/feed");
    const failed = expect(pending).rejects.toThrow(/503/);
    await vi.advanceTimersByTimeAsync(6000);
    await failed;
    vi.useRealTimers();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("throws on an error status, so the run records the source as failed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("no", { status: 403 })),
    );
    await expect(readFeed("https://example.com/feed")).rejects.toThrow(/403/);
  });
});
