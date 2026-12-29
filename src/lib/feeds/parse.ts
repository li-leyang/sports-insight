/**
 * RSS 2.0 and Atom, parsed into plain entries. Pure, unit tested in tests/unit/feeds.test.ts against saved feeds.
 * Only what the brief uses is read; a feed without a channel or a feed element, or an entry without a title or a
 * date, is a changed shape and throws.
 */
import { XMLParser } from "fast-xml-parser";
import { z } from "zod";

export interface FeedEntry {
  /** The guid (RSS) or id (Atom), else the link. */
  id: string;
  title: string;
  /** The page. */
  url?: string;
  /** A podcast episode's audio, from the enclosure. */
  audio?: string;
  /** ISO. */
  published: string;
  /** dc:creator, author or itunes:author. */
  author?: string;
  /** The description or summary as plain text. */
  summary?: string;
  /** content:encoded, as HTML. */
  html?: string;
  categories: string[];
  /** Podcast length, from itunes:duration. */
  durationSeconds?: number;
}

export interface Feed {
  title?: string;
  /** The site's or show's home page. */
  link?: string;
  entries: FeedEntry[];
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  textNodeName: "#text",
  // Titles like "76ers" or "2026" stay text.
  parseTagValue: false,
  trimValues: true,
  processEntities: true,
  htmlEntities: true,
  isArray: (name) => ["item", "entry", "category", "link"].includes(name),
});

/** A text node: a string, or an element with text and attributes. */
const text = z
  .union([z.string(), z.number(), z.object({ "#text": z.union([z.string(), z.number()]).optional() }).loose()])
  .transform((v) => (typeof v === "object" ? String(v["#text"] ?? "") : String(v)).trim());

const rssItem = z
  .object({
    title: text,
    link: z.array(text).optional(),
    guid: text.optional(),
    pubDate: text.optional(),
    "dc:date": text.optional(),
    "dc:creator": text.optional(),
    author: text.optional(),
    "itunes:author": text.optional(),
    description: text.optional(),
    "itunes:summary": text.optional(),
    "content:encoded": text.optional(),
    category: z.array(text).optional(),
    "itunes:duration": text.optional(),
    enclosure: z.object({ "@url": z.string() }).loose().optional(),
  })
  .loose();

const rss = z.object({
  rss: z.object({
    channel: z
      .object({ title: text.optional(), link: z.array(text).optional(), item: z.array(rssItem).default([]) })
      .loose(),
  }),
});

const atomLink = z.object({ "@href": z.string(), "@rel": z.string().optional() }).loose();
const atomEntry = z
  .object({
    id: text,
    title: text,
    link: z.array(atomLink).optional(),
    published: text.optional(),
    updated: text.optional(),
    author: z.object({ name: text.optional() }).loose().optional(),
    summary: text.optional(),
    "media:group": z.object({ "media:description": text.optional() }).loose().optional(),
  })
  .loose();

const atom = z.object({
  feed: z
    .object({ title: text.optional(), link: z.array(atomLink).optional(), entry: z.array(atomEntry).default([]) })
    .loose(),
});

/** HTML to one line of plain text: tags dropped, entities read, spaces collapsed. */
export function plainText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/p>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** "5354", "1:29:14" or "29:14" in seconds. */
export function durationSeconds(value?: string): number | undefined {
  if (!value) return undefined;
  const parts = value.split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return undefined;
  return parts.reduce((total, n) => total * 60 + n, 0);
}

function isoDate(value: string | undefined, where: string): string {
  const at = value ? new Date(value) : undefined;
  if (!at || Number.isNaN(at.getTime())) throw new Error(`Feed entry without a readable date (${value}): ${where}`);
  return at.toISOString();
}

const https = (url?: string) => (url && /^https?:\/\//.test(url) ? url.replace(/^http:/, "https:") : undefined);
const nonEmpty = (s?: string) => (s ? s : undefined);

/** The entries of an RSS or Atom document, newest first. `source` names it in errors. */
export function feedEntries(xml: string, source: string): Feed {
  let doc: unknown;
  try {
    doc = parser.parse(xml);
  } catch (error) {
    throw new Error(`Feed is not XML: ${source}`, { cause: error });
  }
  const asRss = rss.safeParse(doc);
  if (asRss.success) {
    const channel = asRss.data.rss.channel;
    const entries = channel.item.map((item): FeedEntry => {
      const link = item.link?.find(Boolean);
      const description = item.description ?? item["itunes:summary"];
      return {
        id: item.guid || link || `${item.title}|${item.pubDate}`,
        title: plainText(item.title),
        url: https(link),
        audio: https(item.enclosure?.["@url"]),
        published: isoDate(item.pubDate ?? item["dc:date"], source),
        author: nonEmpty(item["dc:creator"] ?? item.author ?? item["itunes:author"]),
        summary: description ? nonEmpty(plainText(description)) : undefined,
        html: nonEmpty(item["content:encoded"]),
        categories: (item.category ?? []).filter(Boolean),
        durationSeconds: durationSeconds(item["itunes:duration"]),
      };
    });
    return { title: channel.title, link: https(channel.link?.find(Boolean)), entries: newestFirst(entries) };
  }
  const asAtom = atom.safeParse(doc);
  if (asAtom.success) {
    const feed = asAtom.data.feed;
    const alternate = (links?: z.infer<typeof atomLink>[]) =>
      https((links?.find((l) => !l["@rel"] || l["@rel"] === "alternate") ?? links?.[0])?.["@href"]);
    const entries = feed.entry.map((entry): FeedEntry => ({
      id: entry.id,
      title: plainText(entry.title),
      url: alternate(entry.link),
      published: isoDate(entry.published ?? entry.updated, source),
      author: nonEmpty(entry.author?.name),
      summary: nonEmpty(plainText(entry.summary ?? entry["media:group"]?.["media:description"] ?? "")),
      categories: [],
    }));
    return { title: feed.title, link: alternate(feed.link), entries: newestFirst(entries) };
  }
  throw new Error(`Feed changed shape (neither RSS nor Atom): ${source}\n${asRss.error.message.slice(0, 500)}`);
}

const newestFirst = (entries: FeedEntry[]) => entries.sort((a, b) => b.published.localeCompare(a.published));
