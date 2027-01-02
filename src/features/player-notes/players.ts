/** Who her notes are about: names in both languages, photo and team, for the Notes page and the game lists. */
import "server-only";

import { allTimePlayer, headshotUrl } from "@/features/players/all-time";
import type { Locale } from "@/i18n/config";
import { playerEnName, playerZhName } from "@/i18n/player-names";
import { getAllPlayers } from "@/lib/espn/client";

export interface NotePlayer {
  id: string;
  /** In the page's language. */
  name: string;
  /** Every name he goes by, for the search. */
  names: string[];
  photo?: string;
  teamId?: string;
}

/** The players with these ids, by id: today's rosters first, then everyone who has played. */
export async function notePlayers(ids: string[], locale: Locale): Promise<Map<string, NotePlayer>> {
  const rostered = new Map((await getAllPlayers().catch(() => [])).map((p) => [p.id, p]));
  return new Map(
    [...new Set(ids)].map((id) => {
      const now = rostered.get(id);
      const en = now?.name ?? playerEnName(id) ?? id;
      const zh = playerZhName(id);
      const photo = now?.headshot ?? (allTimePlayer(id)?.photo ? headshotUrl(id) : undefined);
      return [
        id,
        {
          id,
          name: locale === "zh" ? (zh ?? en) : en,
          names: [en, ...(zh ? [zh] : [])],
          photo,
          teamId: now?.teamId,
        },
      ];
    }),
  );
}
