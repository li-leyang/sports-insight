import Link from "next/link";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import { intlLocale } from "@/i18n/config";
import { franchiseName, teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { seasonLabel } from "@/lib/format";
import type { CareerHigh, CareerHighs, CareerStats, StatLine, Team } from "@/lib/nba/types";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { type StatColumn, StatTable } from "./stat-table";
import { dateTimeFormat, numberFormat } from "@/lib/intl";

/**
 * His career for an active player: per game and totals for the regular season and the playoffs, then the regular
 * season team by team. (The season-by-season table is its own card; this season's numbers are in the stats card.)
 */
export function CareerStatsTables({
  career,
  teams,
  locale,
  t,
}: {
  career: CareerStats;
  teams: Team[];
  locale: Locale;
  t: Translate;
}) {
  const number = numberFormat(intlLocale[locale]);
  const formatted = (line: StatLine): StatLine =>
    Object.fromEntries(
      Object.entries(line).map(([key, value]) => [
        key,
        typeof value === "string"
          ? value
              .split("-")
              .map((part) => (/^[\d,]+$/.test(part) ? number.format(Number(part.replaceAll(",", ""))) : part))
              .join("-")
          : value,
      ]),
    );
  // Phones have room for a short label only.
  const both = (full: string, short: string) => (
    <>
      <span className="sm:hidden">{short}</span>
      <span className="hidden sm:inline">{full}</span>
    </>
  );
  const parts = [
    {
      key: "regular",
      label: both(t("player.careerCard.regularSeason"), t("player.careerCard.regularShort")),
      line: career.regular,
    },
    { key: "playoffs", label: t("player.careerCard.playoffs"), line: career.playoffs },
  ].filter((p) => p.line);
  const averages: StatColumn[] = [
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
  const totals: StatColumn[] = [
    { key: "gamesPlayed", label: t("stats.gpShort") },
    // Not in large type: five-digit totals need the room on a phone.
    { key: "points", label: t("stats.ptsShort") },
    { key: "rebounds", label: t("stats.rebShort") },
    { key: "assists", label: t("stats.astShort") },
    { key: "steals", label: t("stats.stlShort"), wide: true },
    { key: "blocks", label: t("stats.blkShort"), wide: true },
    // Made threes alone: made-attempted totals don't fit a column.
    { key: "threePointers", label: t("stats.threesMadeShort"), wide: true },
  ];
  const byId = new Map(teams.map((team) => [team.id, team]));
  // "2007-16": the 2007-08 season to 2015-16.
  const range = (first: number, last: number) =>
    first === last ? seasonLabel(first) : `${first - 1}-${String(last).slice(2)}`;
  const label = "w-[5.5rem] sm:w-44";
  return (
    <div className="grid gap-6">
      <Section title={t("player.careerCard.perGame")}>
        <StatTable
          columns={averages}
          labelWidth={label}
          rows={parts.map((p) => ({ key: p.key, label: p.label, stats: formatted(p.line!.averages) }))}
        />
      </Section>
      <Section title={t("player.careerCard.totals")}>
        <StatTable
          columns={totals}
          labelWidth={label}
          rows={parts.map((p) => ({
            key: p.key,
            label: p.label,
            stats: formatted({ ...p.line!.totals, threePointers: p.line!.totals.threePointers?.split("-")[0] }),
          }))}
        />
      </Section>
      {career.byTeam.length > 1 && (
        <Section title={t("player.careerCard.byTeam")}>
          <StatTable
            columns={averages}
            labelWidth={label}
            rows={career.byTeam.map((row) => {
              const team = byId.get(row.teamId);
              const name = teamName(
                team ?? { id: row.teamId, name: franchiseName(row.names.at(-1) ?? row.teamId, locale) },
                locale,
                true,
              );
              return {
                key: row.teamId,
                stats: formatted(row.averages),
                label: (
                  <span className="flex min-w-0 items-center gap-2">
                    <TeamLogo src={team?.logo} name={name} size={20} className="shrink-0" />
                    <span className="truncate font-medium">
                      {locale === "en" && team ? both(name, team.abbreviation) : name}
                    </span>
                    <span className="hidden text-xs text-white/40 tabular sm:inline">
                      {range(row.firstSeason, row.lastSeason)}
                    </span>
                  </span>
                ),
              };
            })}
          />
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 text-xs font-semibold text-white/45">{title}</h3>
      {children}
    </section>
  );
}

const HIGH_LABELS: Record<CareerHigh["stat"], Parameters<Translate>[0]> = {
  points: "stats.points",
  rebounds: "stats.rebounds",
  assists: "stats.assists",
  steals: "stats.steals",
  blocks: "stats.blocks",
  threesMade: "player.careerCard.threes",
};

/** His best game in each stat, regular season and playoffs, each with the game (linked) it came in. */
export function CareerHighTiles({
  highs,
  locale,
  t,
}: {
  highs: CareerHighs & { failed: boolean };
  locale: Locale;
  t: Translate;
}) {
  const day = dateTimeFormat(intlLocale[locale], {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    timeZone: "America/New_York",
  });
  const groups = [
    { key: "regular", title: t("player.careerCard.highsRegular"), list: highs.regular },
    { key: "playoffs", title: t("player.careerCard.highsPlayoffs"), list: highs.playoffs },
  ].filter((g) => g.list.length);
  return (
    <div className="grid gap-5">
      {groups.map((group) => (
        <Section key={group.key} title={group.title}>
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {group.list.map((high) => {
              const g = high.game;
              const opponent = teamName({ id: g.opponent.id, name: g.opponent.abbreviation }, locale, true);
              return (
                <li key={high.stat}>
                  <Link
                    href={localePath(locale, `/games/${g.gameId}`)}
                    className="flex h-full flex-col rounded-2xl bg-white/[0.04] px-3 py-2.5 hover:bg-white/[0.07]"
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-xs text-white/50">{t(HIGH_LABELS[high.stat])}</span>
                      {high.times > 1 && (
                        <span className="shrink-0 text-[11px] text-white/40 tabular">
                          {t("player.careerCard.times", { n: high.times })}
                        </span>
                      )}
                    </span>
                    <span className="text-2xl font-bold tabular">{high.value}</span>
                    <span className="truncate text-xs text-white/45 tabular">
                      {day.format(new Date(g.date))} {g.atVs === "@" ? "@" : "vs"} {opponent}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Section>
      ))}
      <p className="text-xs text-white/40">
        {highs.failed ? t("player.careerCard.highsMissing") : t("player.careerCard.highsNote")}
      </p>
    </div>
  );
}
