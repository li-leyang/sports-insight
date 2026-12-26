import type { Locale } from "@/i18n/config";
import { normalizeName, playerZhName, teamExtra } from "@/i18n/names";
import type { PlayerSummary, Team } from "@/lib/nba/types";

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

export function buildSearchIndex(players: PlayerSummary[], teams: Team[], locale: Locale): SearchEntry[] {
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const teamEntries: SearchEntry[] = teams.map((t) => {
    const extra = teamExtra(t.id);
    return {
      kind: "team",
      id: t.id,
      label: locale === "zh" && extra ? extra.zh : t.name,
      detail: t.abbreviation,
      image: t.logo,
      keys: [t.name, t.abbreviation, extra?.zh, extra?.zhShort]
        .filter(Boolean)
        .map((k) => normalizeName(k!))
        .join(" | "),
    };
  });
  const playerEntries: SearchEntry[] = players.map((p) => {
    const zh = playerZhName(p.name);
    const team = p.teamId ? teamById.get(p.teamId) : undefined;
    const extra = p.teamId ? teamExtra(p.teamId) : undefined;
    const teamLabel = team ? (locale === "zh" && extra ? extra.zhShort : team.shortName) : "";
    return {
      kind: "player",
      id: p.id,
      label: locale === "zh" && zh ? zh : p.name,
      detail: [teamLabel, p.position].filter(Boolean).join(" · "),
      image: p.headshot,
      keys: [p.name, zh]
        .filter(Boolean)
        .map((k) => normalizeName(k!))
        .join(" | "),
    };
  });
  return [...teamEntries, ...playerEntries];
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
