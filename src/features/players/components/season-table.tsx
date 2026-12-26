import type { Locale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import type { Translate } from "@/i18n/translator";
import type { SeasonRow } from "@/lib/nba/types";
import { type StatColumn, StatTable } from "./stat-table";

/** Career averages season by season, newest first. Traded seasons show each team and the combined total. */
export function SeasonTable({ seasons, locale, t }: { seasons: SeasonRow[]; locale: Locale; t: Translate }) {
  const columns: StatColumn[] = [
    { key: "gamesPlayed", label: t("stats.gpShort") },
    { key: "minutes", label: t("stats.minShort"), wide: true },
    { key: "points", label: t("stats.ptsShort"), strong: true },
    { key: "rebounds", label: t("stats.rebShort") },
    { key: "assists", label: t("stats.astShort") },
    { key: "steals", label: t("stats.stlShort"), wide: true },
    { key: "blocks", label: t("stats.blkShort"), wide: true },
    { key: "fieldGoalPct", label: t("stats.fieldGoalPct"), wide: true },
    { key: "threePointPct", label: t("stats.threePointPct"), wide: true },
    { key: "freeThrowPct", label: t("stats.freeThrowPct"), wide: true },
  ];
  return (
    <StatTable
      columns={columns}
      collapseAfter={8}
      showAllLabel={t("player.showAllSeasons", { n: new Set(seasons.map((s) => s.season)).size })}
      rows={[...seasons].reverse().map((s) => ({
        key: `${s.season}-${s.team?.id ?? "total"}`,
        stats: s.stats,
        bold: !s.team,
        label: (
          <span className="flex items-center gap-2 whitespace-nowrap">
            <span className="tabular">{s.season}</span>
            <span className="text-white/50">
              {s.team ? teamName({ id: s.team.id, name: s.team.abbreviation }, locale, true) : t("player.total")}
            </span>
          </span>
        ),
      }))}
    />
  );
}
