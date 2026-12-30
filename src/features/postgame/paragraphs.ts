/**
 * A player's answer, in paragraphs that map one to one onto the Chinese translation: splitting the English into
 * paragraphs, chunking long answers, numbering them for the model, reading the numbered translation back as it
 * streams, and checking that every paragraph came back once, in order. Pure, shared by the server and the page,
 * unit tested in tests/unit/postgame-paragraphs.test.ts.
 */

/** A paragraph longer than this is split at sentence ends, so the two columns stay side by side. */
const PARAGRAPH_MAX = 700;
/** One model call translates at most this much, so a long answer streams in pieces and no call runs long. */
const CHUNK_MAX_CHARS = 2400;
const CHUNK_MAX_PARAGRAPHS = 6;

/** Sentences, ending punctuation and closing quotes kept with each. */
function sentences(text: string): string[] {
  return (
    text
      .match(/[^.!?…]+(?:[.!?…]+["'”’)]*|$)\s*/g)
      ?.map((s) => s.trim())
      .filter(Boolean) ?? [text]
  );
}

/** Splits a paragraph that is too long into ones of whole sentences. */
function splitLong(paragraph: string): string[] {
  if (paragraph.length <= PARAGRAPH_MAX) return [paragraph];
  const out: string[] = [];
  let current = "";
  for (const s of sentences(paragraph)) {
    if (current && current.length + s.length + 1 > PARAGRAPH_MAX) {
      out.push(current);
      current = s;
    } else current = current ? `${current} ${s}` : s;
  }
  if (current) out.push(current);
  return out;
}

/**
 * The answer's paragraphs: split at blank lines (or at line breaks, when there are no blank lines), spaces
 * tidied, long ones split at sentence ends.
 */
export function splitParagraphs(source: string): string[] {
  const text = source.replace(/\r\n?/g, "\n").trim();
  if (!text) return [];
  const blocks = /\n\s*\n/.test(text) ? text.split(/\n\s*\n/) : text.split("\n");
  return blocks
    .map((b) => b.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .flatMap(splitLong);
}

/** Paragraphs in groups for one call each, in order. */
export function chunkParagraphs(paragraphs: string[]): string[][] {
  const chunks: string[][] = [];
  let current: string[] = [];
  let size = 0;
  for (const p of paragraphs) {
    if (current.length && (current.length >= CHUNK_MAX_PARAGRAPHS || size + p.length > CHUNK_MAX_CHARS)) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(p);
    size += p.length;
  }
  if (current.length) chunks.push(current);
  return chunks;
}

/** The marker before paragraph `n` in what the model sends and gets: "[[3]]". */
const marker = (n: number) => `[[${n}]]`;

/** Paragraphs numbered from 1, one per block, for the prompt. */
export function numbered(paragraphs: string[]): string {
  return paragraphs.map((p, i) => `${marker(i + 1)} ${p}`).join("\n\n");
}

/**
 * The paragraphs in a numbered text so far, by number: what follows each marker up to the next. While it
 * streams, the last one may still be growing.
 */
export function readNumbered(text: string): { n: number; text: string }[] {
  const out: { n: number; text: string }[] = [];
  const re = /\[\[(\d{1,3})\]\]/g;
  const marks = [...text.matchAll(re)];
  marks.forEach((m, i) => {
    const start = m.index + m[0].length;
    const end = i + 1 < marks.length ? marks[i + 1].index : text.length;
    out.push({ n: Number(m[1]), text: text.slice(start, end).trim() });
  });
  return out;
}

/**
 * The translation's paragraphs if it has exactly `expected` of them, numbered 1 to `expected` in order, none
 * empty; else undefined (the two columns wouldn't line up).
 */
export function checkCount(text: string, expected: number): string[] | undefined {
  const read = readNumbered(text);
  if (read.length !== expected) return undefined;
  if (read.some((p, i) => p.n !== i + 1 || !p.text)) return undefined;
  return read.map((p) => p.text);
}
