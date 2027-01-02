/**
 * The milestone lists' shared view helpers: the names a page shows, and both teams' items in one order. Pure, for
 * the Prep tab's card, Today's lines and the prep's grounding.
 */
import type { Locale } from "@/i18n/config";
import type { Translate } from "@/i18n/translator";
import type { GameMilestones } from "./api";
import type { DescribeContext } from "./describe";

/** Names as the page shows them: the site's Chinese names on the Chinese page. */
export function describeContext(
  data: Pick<GameMilestones, "players">,
  locale: Locale,
  t: Translate,
  timeZone?: string,
): DescribeContext {
  const byId = new Map(data.players.map((p) => [p.id, p]));
  return {
    t,
    locale,
    timeZone,
    name: (id) => {
      const p = byId.get(id);
      return (locale === "zh" && p?.zh) || p?.name || id;
    },
    otherName: (other) => (locale === "zh" && other.zh) || other.name,
  };
}

/** Both teams' players, the better-known first (by career points), each with his items, as one ordered list. */
export function orderedItems(data: GameMilestones, teamId?: string) {
  return data.players
    .filter((p) => p.basis && (!teamId || p.teamId === teamId))
    .sort((a, b) => (b.basis?.baseline.career.pts ?? 0) - (a.basis?.baseline.career.pts ?? 0))
    .flatMap((p) => p.items.map((item) => ({ item, player: p, basis: p.basis! })));
}
