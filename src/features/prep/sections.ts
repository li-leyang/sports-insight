/**
 * Splits a prep's Markdown into the parts the page shows and copies: the brief, each monologue version and
 * the questions. Works on a prep still being written. Pure, unit tested in tests/unit/prep-sections.test.ts.
 */
import { HEADINGS } from "./prompt";

export interface PrepSections {
  brief?: string;
  /** Each version's title ("2:30 版本") and text; `intro` is anything before the first version. */
  monologue?: { intro: string; versions: { title: string; body: string }[] };
  questions?: string;
  /** Whatever came after the three parts, kept so nothing the model wrote is lost. */
  extra?: string;
}

type Part = keyof typeof HEADINGS;

function partOf(title: string, index: number): Part | "extra" {
  const found = (Object.keys(HEADINGS) as Part[]).find((key) => title.includes(HEADINGS[key]));
  if (found) return found;
  // A model that words a heading differently still writes them in order.
  if (/简报|研究|brief/i.test(title)) return "brief";
  if (/独白|monologue/i.test(title)) return "monologue";
  if (/采访|问题|question/i.test(title)) return "questions";
  return (["brief", "monologue", "questions"] as const)[index] ?? "extra";
}

/** Splits on lines that start a heading of `level` hashes (not inside fenced code). */
function splitHeadings(markdown: string, level: number): { title?: string; body: string }[] {
  const marker = new RegExp(`^#{${level}}\\s+(.*)$`);
  const out: { title?: string; body: string[] }[] = [{ body: [] }];
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const match = !fenced && line.match(marker);
    if (match) out.push({ title: match[1].replace(/\s*#+\s*$/, "").trim(), body: [] });
    else out[out.length - 1].body.push(line);
  }
  return out.map((s) => ({ title: s.title, body: s.body.join("\n").trim() }));
}

export function splitPrep(markdown: string): PrepSections {
  const result: PrepSections = {};
  const [, ...parts] = splitHeadings(markdown.replace(/\r\n/g, "\n"), 1);
  const extra: string[] = [];
  parts.forEach((part, index) => {
    const kind = partOf(part.title ?? "", index);
    if (kind === "monologue") {
      const [intro, ...versions] = splitHeadings(part.body, 2);
      result.monologue = {
        intro: intro.body,
        versions: versions.map((v) => ({ title: v.title ?? "", body: v.body })),
      };
    } else if (kind === "extra" || result[kind] !== undefined) {
      extra.push(`# ${part.title}\n\n${part.body}`);
    } else {
      result[kind] = part.body;
    }
  });
  if (extra.length) result.extra = extra.join("\n\n");
  return result;
}

/**
 * Markdown to text to paste into a script or a message: no markup, links as "text (url)", list markers kept
 * so questions stay numbered.
 */
export function plainText(markdown: string): string {
  return markdown
    .replace(/\r\n/g, "\n")
    .replace(/^```.*$/gm, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^\s*([-*_])\1{2,}\s*$/gm, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, (_, text: string, url: string) =>
      text === url ? url : `${text} (${url})`,
    )
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^(\s*)[*+]\s+/gm, "$1- ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** A monologue version's length in Chinese characters, to check it against its time. */
export function chineseCharacters(text: string): number {
  return (plainText(text).match(/[一-鿿]/g) ?? []).length;
}

/** Normalizes a URL for comparing links with the pages the research found. */
export function normalizeUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    for (const key of [...u.searchParams.keys()]) if (/^utm_/i.test(key)) u.searchParams.delete(key);
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    return `${host}${u.pathname.replace(/\/+$/, "")}${u.search}`;
  } catch {
    return url;
  }
}
