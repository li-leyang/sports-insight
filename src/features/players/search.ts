/** Search entries and matching. Runs in the browser; the index is built on the server (search-index.ts). */
import { normalizeName } from "@/i18n/names";

export interface SearchEntry {
  kind: "player" | "team";
  id: string;
  /** Name in the current language. */
  label: string;
  /** Secondary line, e.g. team and position. */
  detail: string;
  image?: string;
  /** Normalized English and Chinese names joined, used for matching. */
  keys: string;
}

/** Ranks entries: whole-word prefix matches first, then substring matches. */
export function searchEntries(entries: SearchEntry[], query: string, limit = 12): SearchEntry[] {
  const q = normalizeName(query);
  if (!q) return [];
  const scored: { entry: SearchEntry; score: number }[] = [];
  for (const entry of entries) {
    const idx = entry.keys.indexOf(q);
    if (idx === -1) continue;
    const wordStart = idx === 0 || entry.keys[idx - 1] === " ";
    scored.push({ entry, score: (wordStart ? 0 : 10) + (entry.kind === "team" ? 0 : 1) + idx / 1000 });
  }
  return scored
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((s) => s.entry);
}
