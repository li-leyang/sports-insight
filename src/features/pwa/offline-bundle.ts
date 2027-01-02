import "server-only";
import { createHash } from "node:crypto";
import type { Locale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import { getRosterFetched } from "@/lib/espn/client";
import type { Game } from "@/lib/nba/types";

/**
 * Who the service worker keeps pages for: a hash of the account id, never the id itself. The worker wipes one
 * account's pages before keeping another's (src/features/pwa/service-worker.js, SET_USER).
 */
export function offlineUserKey(userId: string): string {
  return createHash("sha256").update(`offline:${userId}`).digest("hex").slice(0, 32);
}

/** The pages "Save for offline" keeps for a game, grouped as its card lists them. */
export interface OfflineBundle {
  /** The game in her language ("401910246:zh"): a game saved in both languages is two saves. */
  id: string;
  /** "Lakers @ Celtics", as the card and the offline page name the game. */
  label: string;
  tipOff: string;
  urls: string[];
}

/**
 * Everything she needs for a game at an arena with no connection, in her language: Today, her prep (the tab,
 * the game's own prep link and each prep she wrote for it), the post-game tab and the game's post-game page,
 * the game page, both teams, and every player on both rosters.
 */
export async function offlineBundle(
  game: Game,
  label: string,
  locale: Locale,
  prepIds: string[] = [],
): Promise<OfflineBundle> {
  const at = (path: string) => localePath(locale, path);
  const teams = [game.away.team.id, game.home.team.id];
  const rosters = await Promise.all(
    teams.map((id) =>
      getRosterFetched(id)
        .then((r) => r.data)
        .catch(() => []),
    ),
  );
  const players = [...new Set(rosters.flat().map((p) => p.id))];
  const urls = [
    at("/"),
    at("/prep"),
    at(`/prep?game=${game.id}`),
    ...prepIds.map((id) => at(`/prep?prep=${id}`)),
    at("/postgame"),
    at(`/games/${game.id}`),
    at(`/games/${game.id}/postgame`),
    ...teams.map((id) => at(`/teams/${id}`)),
    ...players.map((id) => at(`/players/${id}`)),
  ];
  return { id: `${game.id}:${locale}`, label, tipOff: game.date, urls };
}
