/**
 * Reads the `owner` field of an English Wikipedia team infobox into a list of owners.
 * Unit tested in tests/unit/owners-parser.test.ts.
 *
 * The field is free text, so the parser only accepts the shapes the NBA teams use today and stops on
 * anything else, so a new shape gets handled instead of silently dropped:
 *   [[A]] (majority)                         a person with a stake or role
 *   [[A]] & [[B]] (majority)                 several people sharing a note
 *   [[A]], [[B]], and C                      a list, linked or not
 *   [[Company]] ([[A]], Chairman)            a company, with the person who runs it and their role
 *   [[Company]]                              a company on its own
 *   {{ubl|[[A]] (majority)|[[B]]}}           bullet lists and <br> line breaks
 */
import { plain } from "./infobox.mjs";

/** Notes after a name, as a stable key (translated by the app). `Chairman and CEO` and friends fold into one. */
const NOTES = [
  [/^majority$/i, "majority"],
  [/^minority$/i, "minority"],
  [/^co-?owners?$/i, "coOwner"],
  [/^(?:owner\s*\/\s*)?governor$/i, "governor"],
  [/^suspended$/i, "suspended"],
  [/^chairman$/i, "chairman"],
  [/^chairman and controlling owner$/i, "chairman"],
  [/^executive chairman$/i, "executiveChairman"],
  [/^chairman and ceo$/i, "chairmanCeo"],
];

/** "majority" to its key; "69%" stays as is; anything unknown is undefined. */
export function noteKey(text) {
  const t = text.trim();
  if (/^\d+(?:\.\d+)?%$/.test(t)) return t;
  return NOTES.find(([re]) => re.test(t))?.[1];
}

const ORG =
  /\b(?:LLC|Inc\.?|L\.P\.|Ltd\.?|Trusts?|Entertainment|Sports|Group|Ventures|Partners|Holdings|Enterprises|Corporation|Corp\.?)$/i;

/** The balanced `{{template|...}}` list wrappers become line breaks between their items. */
function flattenLists(text) {
  const open = /\{\{\s*(?:ubl|unbulleted list|plainlist|flatlist|bulleted list)\s*\|?/gi;
  let out = text;
  for (let m = open.exec(out); m; m = open.exec(out)) {
    let depth = 1;
    let i = m.index + m[0].length;
    let body = "";
    for (; i < out.length && depth > 0; i++) {
      const pair = out.slice(i, i + 2);
      if (pair === "{{" || pair === "[[") {
        depth++;
        body += pair;
        i++;
      } else if (pair === "}}" || pair === "]]") {
        depth--;
        if (depth > 0) body += pair;
        i++;
      } else if (out[i] === "|" && depth === 1) body += "\n";
      else body += out[i];
    }
    out = out.slice(0, m.index) + "\n" + body + "\n" + out.slice(i);
    open.lastIndex = m.index;
  }
  return out;
}

/** Text with wiki links swapped for placeholders, so commas and ampersands inside titles can't split names. */
function maskLinks(text) {
  const links = [];
  const masked = text.replace(/\[\[([^\]]+)\]\]/g, (_, inner) => {
    const [target, label] = inner.split("|");
    links.push({ title: target.split("#")[0].trim(), label: (label ?? target).trim() });
    return `\u0000${links.length - 1}\u0000`;
  });
  return { masked, links };
}

/** A person's display name: the link label, unless it is a first name only ("Mat"), then the article title. */
function displayName(link) {
  const title = link.title.replace(/\s*\([^)]*\)$/, "");
  return /\s/.test(link.label) ? link.label : title;
}

/** One name from the masked text: a link placeholder or plain words. */
function item(text, links) {
  const t = text.trim();
  const link = /^\u0000(\d+)\u0000$/.exec(t);
  if (link) {
    const l = links[Number(link[1])];
    return { name: displayName(l), title: l.title };
  }
  if (t.includes("\u0000")) throw new Error(`Can't read owner name: ${text}`);
  return { name: plain(t).replaceAll("\u0001", ","), title: undefined };
}

/** Splits a list of names on commas, "and" and "&", and between adjacent links. */
function names(text, links) {
  return text
    .replace(/\u0000\s+(?=\u0000)/g, "\u0000,")
    .replace(/(\u0000)(?=\u0000\d)/g, "$1,")
    .split(/\s*(?:,|&|\band\b)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => item(s, links));
}

const kind = (name) => (ORG.test(name) ? "org" : "person");

function parseSegment(raw, links) {
  // The last top-level parenthesis is either a note ("(majority)") or the people behind a company.
  const paren = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(raw);
  const lead = paren ? paren[1] : raw;
  const inner = paren?.[2];
  if (inner !== undefined) {
    const key = noteKey(inner);
    if (key) return names(lead, links).map((o) => ({ ...o, kind: kind(o.name), note: key }));
    // "(A, B, Chairman)": the trailing comma part is the role when it is one.
    const parts = inner.split(/\s*,\s*(?=[^,]*$)/);
    const role = parts.length > 1 ? noteKey(parts[1]) : undefined;
    const peopleText = role ? parts[0] : inner;
    const companies = names(lead, links);
    if (companies.length !== 1) throw new Error(`Expected one company before "(${inner})"`);
    const via = { name: companies[0].name, title: companies[0].title };
    return names(peopleText, links).map((o) => ({ ...o, kind: "person", via, ...(role ? { note: role } : {}) }));
  }
  return names(lead, links).map((o) => ({ ...o, kind: kind(o.name) }));
}

/**
 * `{ owners, pendingSale }` from the infobox's owner field (wikitext).
 * Each owner: `{ name, title?, kind: "person" | "org", note?, via?: { name, title? } }`, in Wikipedia's order.
 */
export function parseOwners(field) {
  const pendingSale = /(?:in the process of being sold|being sold|sale pending|pending sale)/i.test(field);
  const text = flattenLists(
    field
      .replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/g, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/\{\{efn\|(?:[^{}]|\{\{[^{}]*\}\})*\}\}/gi, "")
      .replace(/'''?/g, ""),
  );
  const { masked: linked, links } = maskLinks(text);
  // A company suffix after a comma ("Memphis Basketball, LLC") is part of the name.
  const masked = linked.replace(/,\s*(LLC|Inc\.?|L\.P\.|Ltd\.?)/g, "\u0001 $1");
  const lines = masked
    .split(/<br\s*\/?>|\n|^\s*\*/gim)
    .map((l) => l.trim())
    .filter(Boolean);
  // "([[A]], Chairman)" on its own line belongs to the company on the line before.
  const segments = [];
  for (const line of lines) {
    if (line.startsWith("(") && segments.length) segments[segments.length - 1] += ` ${line}`;
    else segments.push(line);
  }
  const owners = segments.flatMap((s) => parseSegment(s, links));
  if (!owners.length) throw new Error(`No owners found in: ${field}`);
  return { owners, pendingSale };
}
