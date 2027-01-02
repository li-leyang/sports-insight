/** What kind of page a kept page is, as the offline card groups them (page keys as the service worker has them). */
export type PageKind = "prep" | "postgame" | "game" | "teams" | "players" | "today";

const PAGE_KINDS: PageKind[] = ["prep", "postgame", "game", "teams", "players", "today"];

/** "/zh/prep?game=1" -> "prep"; "/zh/games/1/postgame" -> "postgame"; "/zh" -> "today". */
export function pageKind(key: string): PageKind | undefined {
  const [, , section, , sub] = key.split("?")[0].split("/");
  if (!section) return "today";
  if (section === "prep") return "prep";
  if (section === "postgame") return "postgame";
  if (section === "games") return sub === "postgame" ? "postgame" : "game";
  if (section === "teams") return "teams";
  if (section === "players") return "players";
  return undefined;
}

/** For each kind a game keeps: how many of its pages are kept, of how many. */
export function pagesByKind(pages: { key: string; saved: boolean }[]) {
  const counts = new Map<PageKind, { saved: number; total: number }>();
  for (const page of pages) {
    const kind = pageKind(page.key);
    if (!kind) continue;
    const count = counts.get(kind) ?? { saved: 0, total: 0 };
    count.total += 1;
    if (page.saved) count.saved += 1;
    counts.set(kind, count);
  }
  return PAGE_KINDS.flatMap((kind) => {
    const count = counts.get(kind);
    return count ? [{ kind, ...count }] : [];
  });
}
