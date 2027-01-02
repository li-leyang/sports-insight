import type { Locale } from "@/i18n/config";
import { intlLocale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import type { PlayerGame } from "@/lib/nba/types";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { type StatColumn, StatTable } from "./stat-table";
import { dateTimeFormat } from "@/lib/intl";

/** This season's box score lines, newest first; the latest ten show until she asks for all. */
export function RecentGames({ games, locale, t }: { games: PlayerGame[]; locale: Locale; t: Translate }) {
  const fmt = dateTimeFormat(intlLocale[locale], {
    month: "numeric",
    day: "numeric",
    timeZone: "America/New_York",
  });
  const columns: StatColumn[] = [
    { key: "points", label: t("stats.ptsShort"), strong: true },
    { key: "rebounds", label: t("stats.rebShort") },
    { key: "assists", label: t("stats.astShort") },
    { key: "steals", label: t("stats.stlShort"), wide: true },
    { key: "blocks", label: t("stats.blkShort"), wide: true },
    { key: "fieldGoals", label: t("stats.fgShort") },
    { key: "threePointers", label: t("stats.threeShort"), wide: true },
    { key: "freeThrows", label: t("stats.ftShort"), wide: true },
    { key: "minutes", label: t("stats.minShort"), wide: true },
  ];
  return (
    <StatTable
      columns={columns}
      collapseAfter={10}
      showAllLabel={t("player.showAllGames", { n: games.length })}
      rows={games.map((g) => ({
        key: g.gameId,
        stats: g.stats,
        label: (
          <span className="flex items-center gap-2 whitespace-nowrap">
            <span className="w-10 text-white/45 tabular">{fmt.format(new Date(g.date))}</span>
            <span className="w-4 text-center text-xs text-white/40">{g.atVs === "@" ? "@" : "vs"}</span>
            <TeamLogo src={g.opponent.logo} name={g.opponent.name} size={22} />
            <span className="font-medium">
              {teamName({ id: g.opponent.id, name: g.opponent.abbreviation }, locale, true)}
            </span>
            {g.result && (
              <span className={cn("text-xs font-bold", g.result === "W" ? "text-mint-400" : "text-rose-400")}>
                {g.result}
              </span>
            )}
          </span>
        ),
      }))}
    />
  );
}
