/**
 * Reads Wikipedia tables (`{| class="wikitable" ... |}`) into headers and rows of cell wikitext, and the
 * player cells used on NBA record pages. Unit tested in tests/unit/wikitable-parser.test.ts.
 */
import { plain } from "./infobox.mjs";

/** Every top-level table in a page, as wikitext. */
export function tablesOf(wikitext) {
  const tables = [];
  let depth = 0;
  let start = -1;
  const lines = wikitext.split("\n");
  let offset = 0;
  for (const line of lines) {
    const trimmed = line.trimStart();
    if (trimmed.startsWith("{|")) {
      if (depth === 0) start = offset;
      depth++;
    } else if (trimmed.startsWith("|}") && depth > 0) {
      depth--;
      if (depth === 0) tables.push(wikitext.slice(start, offset + line.length));
    }
    offset += line.length + 1;
  }
  return tables;
}

/** Splits on `sep` outside [[links]] and {{templates}}. */
function splitTop(text, sep) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < text.length; i++) {
    const pair = text.slice(i, i + 2);
    if (pair === "{{" || pair === "[[") {
      depth++;
      current += pair;
      i++;
    } else if (pair === "}}" || pair === "]]") {
      depth--;
      current += pair;
      i++;
    } else if (depth === 0 && text.startsWith(sep, i)) {
      parts.push(current);
      current = "";
      i += sep.length - 1;
    } else current += text[i];
  }
  parts.push(current);
  return parts;
}

/** A cell's attributes and content: `style="x" rowspan=2 | 5` gives { rowspan: 2, content: "5", attrs }. */
function cell(raw) {
  const parts = splitTop(raw, "|");
  const hasAttrs = parts.length > 1 && /^\s*[a-z-]+\s*=/i.test(parts[0]);
  const attrs = hasAttrs ? parts[0] : "";
  const content = (hasAttrs ? parts.slice(1).join("|") : raw).trim();
  const rowspan = Number(/rowspan\s*=\s*"?(\d+)/i.exec(attrs)?.[1] ?? 1);
  return { attrs, content, rowspan };
}

/**
 * A table's header labels (plain text) and rows (each an array of `{ attrs, content }` in column order).
 * Cells spanning several rows (`rowspan`, used for ties) are repeated into the rows they cover.
 */
export function parseTable(table) {
  const body = table.replace(/^\{\|[^\n]*\n/, "").replace(/\n\|\}\s*$/, "");
  const chunks = body.split(/(?:^|\n)\|-[^\n]*/);
  const headers = [];
  const rows = [];
  const carry = []; // column -> { cell, left }
  for (const chunk of chunks) {
    const cells = [];
    let isHeader = false;
    let current;
    for (const line of chunk.split("\n")) {
      if (line.startsWith("!")) {
        isHeader = true;
        for (const part of splitTop(line.slice(1), "!!")) cells.push((current = { raw: part }));
      } else if (line.startsWith("|") && !line.startsWith("|+")) {
        for (const part of splitTop(line.slice(1), "||")) cells.push((current = { raw: part }));
      } else if (current && line.trim()) current.raw += `\n${line}`;
    }
    if (!cells.length) continue;
    if (isHeader && !rows.length) {
      headers.push(...cells.map((c) => plain(cell(c.raw).content).replace(/\s+/g, " ")));
      continue;
    }
    const row = [];
    let source = cells.map((c) => cell(c.raw));
    for (let col = 0; source.length || carry[col]?.left; col++) {
      if (carry[col]?.left) {
        row.push(carry[col].cell);
        carry[col].left--;
      } else {
        const next = source.shift();
        if (!next) break;
        row.push(next);
        if (next.rowspan > 1) carry[col] = { cell: next, left: next.rowspan - 1 };
      }
    }
    rows.push(row);
  }
  return { headers, rows };
}

/**
 * The player in a record table cell: `{{sortname|LeBron|James}}^` or `[[Wilt Chamberlain]]*`.
 * Returns their name, Wikipedia article title, and the page's markers for active players (^, light blue)
 * and Hall of Famers (*, yellow).
 */
export function playerCell({ attrs = "", content }) {
  let name;
  let title;
  const sortname = /\{\{\s*sortname\s*\|([^}]*)\}\}/i.exec(content);
  if (sortname) {
    const args = sortname[1].split("|").map((s) => s.trim());
    const named = Object.fromEntries(args.filter((a) => a.includes("=")).map((a) => a.split("=").map((s) => s.trim())));
    const [first = "", last = "", link = ""] = args.filter((a) => !a.includes("="));
    name = `${first} ${last}`.trim();
    // {{sortname|Larry|Johnson|dab=basketball, born 1969}} links to "Larry Johnson (basketball, born 1969)".
    title = link && link !== "nolink" ? link : named.dab ? `${name} (${named.dab})` : name;
  } else {
    const link = /\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/.exec(content);
    if (!link) return undefined;
    title = link[1].trim();
    name = (link[2] ?? link[1]).trim();
  }
  const marks = attrs + content.replace(/\{\{[^{}]*\}\}|\[\[[^\]]*\]\]/g, "");
  return {
    name,
    title,
    active: /\^/.test(marks) || /CFECEC/i.test(attrs),
    hallOfFame: /\*/.test(marks) || /FFFF99/i.test(attrs),
  };
}

/** A whole number in a cell, e.g. "43,850" or "[[...|100]]"; undefined for "—". */
export function numberCell({ content }) {
  const text = plain(content).replace(/\{\{[^}]*\}\}/g, "");
  const m = /^\s*([\d,]+)\b/.exec(text);
  return m ? Number(m[1].replaceAll(",", "")) : undefined;
}

/** A `{{dts|1962|03|02}}` or "March 2, 1962" cell as `YYYY-MM-DD`. */
export function dateCell({ content }) {
  const dts = /\{\{\s*dts\s*\|\s*(\d{4})\s*\|\s*(\d{1,2})\s*\|\s*(\d{1,2})/i.exec(content);
  if (dts) return `${dts[1]}-${dts[2].padStart(2, "0")}-${dts[3].padStart(2, "0")}`;
  const parsed = Date.parse(`${plain(content)} UTC`);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString().slice(0, 10) : undefined;
}
