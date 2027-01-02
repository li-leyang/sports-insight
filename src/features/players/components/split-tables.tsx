import type { ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import { intlLocale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import type { MessageKey, Translate } from "@/i18n/translator";
import type { SplitGroup, SplitRow } from "@/lib/nba/types";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { type StatColumn, StatTable, type StatTableRow } from "./stat-table";
import { dateTimeFormat } from "@/lib/intl";

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

const fixedLabels: Record<string, MessageKey> = {
  home: "games.home",
  road: "games.away",
  wins: "player.inWins",
  losses: "player.inLosses",
  preAllStar: "player.preAllStar",
  postAllStar: "player.postAllStar",
};

const groupTitles: Record<Exclude<SplitGroup, "opponent">, MessageKey> = {
  venue: "player.venueSplit",
  result: "player.resultSplit",
  month: "player.monthSplit",
};

export interface OpponentInfo {
  id: string;
  name: string;
  shortName: string;
  logo?: string;
}

/**
 * This season's splits for interview prep: the next opponent first, then home and road, wins and losses,
 * months, and every opponent faced.
 */
export function SplitTables({
  splits,
  nextOpponent,
  opponents,
  locale,
  t,
}: {
  splits: SplitRow[];
  nextOpponent?: string;
  opponents: Map<string, OpponentInfo>;
  locale: Locale;
  t: Translate;
}) {
  const monthName = dateTimeFormat(intlLocale[locale], { month: "long", timeZone: "UTC" });
  const columns: StatColumn[] = [
    { key: "gamesPlayed", label: t("stats.gpShort") },
    { key: "minutes", label: t("stats.minShort"), wide: true },
    { key: "points", label: t("stats.ptsShort"), strong: true },
    { key: "rebounds", label: t("stats.rebShort") },
    { key: "assists", label: t("stats.astShort") },
    { key: "fieldGoalPct", label: t("stats.fieldGoalPct"), wide: true },
    { key: "threePointPct", label: t("stats.threePointPct"), wide: true },
  ];

  function opponentLabel(id: string, fallback: string) {
    const team = opponents.get(id);
    return (
      <span className="flex items-center gap-2 whitespace-nowrap">
        <TeamLogo src={team?.logo} name={team?.name ?? fallback} size={22} />
        <span className="font-medium">{teamName({ id, name: team?.shortName ?? fallback }, locale, true)}</span>
      </span>
    );
  }

  function label(row: SplitRow) {
    if (row.group === "opponent") return opponentLabel(row.key, row.label);
    const month = MONTHS.indexOf(row.key);
    if (month >= 0) return monthName.format(Date.UTC(2000, month, 1));
    return fixedLabels[row.key] ? t(fixedLabels[row.key]) : row.label;
  }

  // Until the All-Star break "before" equals the season total, so show the pair only once both exist.
  const allStar = splits.filter((s) => s.key === "preAllStar" || s.key === "postAllStar");
  const shown = allStar.length === 2 ? splits : splits.filter((s) => !allStar.includes(s));
  const table = (rows: StatTableRow[], extra?: Partial<Parameters<typeof StatTable>[0]>) => (
    <StatTable columns={columns} rows={rows} labelWidth="w-32 sm:w-40" {...extra} />
  );
  const toRow = (row: SplitRow) => ({ key: `${row.group}-${row.key}`, label: label(row), stats: row.stats });
  const next = shown.find((s) => s.group === "opponent" && s.key === nextOpponent);
  const others = shown.filter((s) => s.group === "opponent");

  return (
    <div className="gap-8 lg:columns-2 [&>section]:mb-6 [&>section]:break-inside-avoid [&>section:last-child]:mb-0">
      {next && <Section title={t("player.nextOpponent")}>{table([{ ...toRow(next), highlight: true }])}</Section>}
      {(Object.keys(groupTitles) as (keyof typeof groupTitles)[]).map((group) => {
        const rows = shown.filter((s) => s.group === group);
        return rows.length ? (
          <Section key={group} title={t(groupTitles[group])}>
            {table(rows.map(toRow))}
          </Section>
        ) : null;
      })}
      {others.length > 0 && (
        <Section title={t("player.opponentSplit")}>
          {table(
            others.map((row) => ({ ...toRow(row), highlight: row.key === nextOpponent })),
            { collapseAfter: 5, showAllLabel: t("player.showAllTeams", { n: others.length }) },
          )}
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 text-xs font-semibold tracking-wide text-white/45 uppercase">{title}</h3>
      {children}
    </section>
  );
}
