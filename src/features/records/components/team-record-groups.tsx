import { Flame, Medal, Repeat, Scale, Shield, Target, Trophy, Waves } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { seasonEndYear } from "@/features/calendar/model";
import type { Locale } from "@/i18n/config";
import { franchiseName } from "@/i18n/names";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { formatDay, seasonLabel } from "@/lib/format";
import type { TeamRecordGroup, TeamRecordGroupKey, TeamRecordHolder } from "../team-records";

const ICONS: Record<TeamRecordGroupKey, ReactNode> = {
  season: <Trophy className="size-4" />,
  streaks: <Repeat className="size-4" />,
  margins: <Scale className="size-4" />,
  points: <Flame className="size-4" />,
  shooting: <Target className="size-4" />,
  boards: <Waves className="size-4" />,
  defense: <Shield className="size-4" />,
  franchise: <Medal className="size-4" />,
};

/** A holder's details: teams and score, then when, then the half, quarter or overtimes. */
function details(h: TeamRecordHolder, locale: Locale, t: Translate): { teams: string; score?: string; when: string[] } {
  const names = h.teams.map((team) => franchiseName(team, locale));
  const matchup = names.length === 2 ? t("teamRecords.versus", { team: names[0], other: names[1] }) : names[0];
  const score = h.score && `${h.score[0]}–${h.score[1]}`;
  const day = (d: string) => formatDay(d, locale, { weekday: undefined, year: "numeric" });
  const when: string[] = [];
  if (h.date) when.push(h.dateTo ? t("teamRecords.range", { from: day(h.date), to: day(h.dateTo) }) : day(h.date));
  else if (h.season)
    when.push(
      h.seasonTo
        ? t("teamRecords.range", { from: seasonLabel(h.season), to: seasonLabel(h.seasonTo) })
        : t("teamRecords.season", { season: seasonLabel(h.season) }),
    );
  if (h.half) when.push(t(`teamRecords.half.${h.half === 1 ? "first" : "second"}`));
  if (h.quarter) when.push(t("teamRecords.quarter", { n: h.quarter }));
  if (h.overtimes) when.push(t("teamRecords.overtimes", { n: h.overtimes }));
  return { teams: matchup, score, when };
}

/**
 * The NBA's team records by group: each record's title, its value, and who set it when.
 * Records set in the last two seasons are marked as recent.
 */
export function TeamRecordGroups({
  groups,
  season,
  fetchedAt,
  failed,
  locale,
  t,
}: {
  groups: TeamRecordGroup[];
  /** The current season's end year. */
  season: number;
  /** When Wikipedia was read, and whether the latest refresh failed. */
  fetchedAt?: string;
  failed: boolean;
  locale: Locale;
  t: Translate;
}) {
  const recent = (h: TeamRecordHolder) =>
    (h.date ? seasonEndYear(h.dateTo ?? h.date) : (h.seasonTo ?? h.season ?? 0)) >= season - 1;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <p className="text-sm text-white/55">{t("teamRecords.source")}</p>
        {fetchedAt && (
          <FreshnessStamp
            at={fetchedAt}
            cadence="daily"
            verb="checked"
            failed={failed}
            source={t("sources.wikipedia")}
          />
        )}
      </div>
      <div className="gap-4 lg:columns-2">
        {groups.map((group) => (
          <Card key={group.key} className="mb-4 break-inside-avoid p-4 sm:p-5">
            <CardHeader title={t(`teamRecords.groups.${group.key}`)} icon={ICONS[group.key]} className="mb-2" />
            <ul aria-label={t(`teamRecords.groups.${group.key}`)} className="divide-y divide-white/5">
              {group.records.map((record) => {
                const fresh = record.holders.some(recent);
                const top = record.holders[0];
                return (
                  <li
                    key={record.en}
                    className={cn(
                      "flex gap-4 py-3",
                      fresh && "-mx-2 rounded-xl bg-court-400/10 px-2 ring-1 ring-court-400/25 ring-inset",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-white/90">
                        {locale === "zh" ? record.zh : record.en}
                        {fresh && (
                          <span className="ml-2 text-xs font-semibold text-court-300">{t("teamRecords.recent")}</span>
                        )}
                      </h3>
                      <ul className="mt-1 grid gap-1">
                        {record.holders.map((h, i) => {
                          const d = details(h, locale, t);
                          return (
                            <li key={i} className="text-sm leading-snug">
                              <span className="text-white/75">
                                {d.teams}
                                {d.score && <span className="whitespace-nowrap"> · {d.score}</span>}
                              </span>
                              {d.when.length > 0 && (
                                <span className="block text-xs text-white/45">{d.when.join(" · ")}</span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-xl font-bold whitespace-nowrap text-gold-400 tabular">{top.value}</div>
                      {top.pct && <div className="text-xs text-white/45 tabular">{top.pct}</div>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
