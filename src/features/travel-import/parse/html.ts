/**
 * Just enough HTML handling to read booking emails without a DOM: their visible text as lines, and the
 * schema.org data some senders embed (JSON-LD scripts and microdata attributes).
 */

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ensp: " ",
  emsp: " ",
  thinsp: " ",
  zwnj: "",
  zwj: "",
  shy: "",
  ndash: "-",
  mdash: "-",
  middot: "·",
  bull: "•",
  rarr: "→",
  hellip: "…",
  copy: "©",
  reg: "®",
  trade: "™",
  rsquo: "'",
  lsquo: "'",
  rdquo: '"',
  ldquo: '"',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === "#") {
      const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : whole;
    }
    return NAMED[name.toLowerCase()] ?? whole;
  });
}

/** Invisible characters senders sprinkle into text (zero-width spaces and joiners, soft hyphens, BOM). */
const INVISIBLE = /[\u200b-\u200d\u2060\ufeff\u00ad\u034f]/g;

/** Normalizes one line: invisible characters out, every kind of space as one plain space, dashes as "-". */
export function cleanLine(s: string): string {
  return s
    .replace(INVISIBLE, "")
    .replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000\t]/g, " ")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/ {2,}/g, " ")
    .trim();
}

const BLOCK =
  /<\/?(?:p|div|tr|td|th|li|ul|ol|h[1-6]|table|tbody|thead|tfoot|section|header|footer|article|center|blockquote|dt|dd|dl|hr)\b[^>]*>|<br\s*\/?>/gi;

/** The email's visible text, one line per block or table cell, blank lines dropped. */
export function htmlToLines(html: string): string[] {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|head|title)\b[\s\S]*?<\/\1\s*>/gi, "")
    // Line breaks in HTML source are just spaces; only blocks and <br> start new lines.
    .replace(/\s+/g, " ")
    .replace(BLOCK, "\n")
    .replace(/<[^>]*>/g, "");
  return textToLines(decodeEntities(text));
}

export function textToLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map(cleanLine)
    .filter((l) => l.length > 0);
}

/** Every JSON-LD block in the HTML, parsed; blocks that aren't valid JSON are skipped. */
export function extractJsonLd(html: string): unknown[] {
  const out: unknown[] = [];
  const re = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script\s*>/gi;
  for (const m of html.matchAll(re)) {
    const body = m[1].trim().replace(/^<!--|-->$/g, "");
    try {
      out.push(JSON.parse(body));
    } catch {
      try {
        // Some senders HTML-escape the JSON inside the script.
        out.push(JSON.parse(decodeEntities(body)));
      } catch {
        // Not JSON: skip it.
      }
    }
  }
  return out;
}

const VOID = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr",
]);

function attributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-z_:][-a-z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/gi;
  const body = tag.replace(/^<\/?[a-z0-9]+/i, "").replace(/\/?>$/, "");
  for (const m of body.matchAll(re)) attrs[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  return attrs;
}

type Item = Record<string, unknown> & { "@type"?: string };

interface Open {
  name: string;
  /** The item this element starts (itemscope), if any. */
  item?: Item;
  /** Properties this element sets on its parent item when it closes, from its text. */
  props?: string[];
  owner?: Item;
  text: string;
}

function addProp(item: Item, names: string[], value: unknown) {
  for (const name of names) {
    const prev = item[name];
    item[name] = prev === undefined ? value : Array.isArray(prev) ? [...prev, value] : [prev, value];
  }
}

/** schema.org items written as microdata (itemscope / itemtype / itemprop), top-level items only. */
export function extractMicrodata(html: string): unknown[] {
  if (!/itemscope/i.test(html)) return [];
  const roots: Item[] = [];
  const stack: Open[] = [];
  const currentItem = () => {
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i].item) return stack[i].item;
    return undefined;
  };
  const source = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "");
  const re = /<\/?([a-z0-9]+)\b[^>]*>|([^<]+)/gi;
  for (const m of source.matchAll(re)) {
    if (m[2] !== undefined) {
      const text = decodeEntities(m[2]);
      for (const open of stack) if (open.props) open.text += text;
      continue;
    }
    const tag = m[0];
    const name = m[1].toLowerCase();
    if (tag.startsWith("</")) {
      const at = stack.map((o) => o.name).lastIndexOf(name);
      if (at < 0) continue;
      for (const open of stack.splice(at).reverse()) {
        if (open.props && open.owner && !open.item) addProp(open.owner, open.props, cleanLine(open.text));
      }
      continue;
    }
    const attrs = attributes(tag);
    const props = attrs.itemprop?.split(/\s+/).filter(Boolean);
    const owner = currentItem();
    const scoped = "itemscope" in attrs;
    const isVoid = VOID.has(name) || tag.endsWith("/>");
    if (scoped) {
      const type = attrs.itemtype?.split(/\s+/)[0]?.replace(/^https?:\/\/schema\.org\//i, "");
      const item: Item = type ? { "@type": type } : {};
      if (props && owner) addProp(owner, props, item);
      else roots.push(item);
      if (!isVoid) stack.push({ name, item, text: "" });
      continue;
    }
    if (props && owner) {
      const direct = attrs.content ?? attrs.datetime ?? (name === "link" || name === "a" ? attrs.href : undefined);
      const value = direct ?? (name === "img" ? attrs.src : undefined);
      if (value !== undefined) {
        addProp(owner, props, value);
        if (!isVoid) stack.push({ name, text: "" });
        continue;
      }
      if (!isVoid) stack.push({ name, props, owner, text: "" });
      continue;
    }
    if (!isVoid) stack.push({ name, text: "" });
  }
  return roots;
}
