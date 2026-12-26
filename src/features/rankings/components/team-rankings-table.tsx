import Link from "next/link";
import { TeamLogo } from "@/features/teams/components/team-logo";
import type { Locale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { formatMetric, type RankedTeam, TEAM_METRICS, type TeamMetricKey } from "../metrics";

function rankTone(rank: number, teams: number): string {
  if (rank <= 5) return "text-mint-400";
  if (rank > teams - 5) return "text-rose-400";
  return "text-white/40";
}

/**
 * Every team (rows) on every metric (columns): the value and its league rank, best five in green,
 * worst five in red. Column headers re-sort the table.
 */
export function TeamRankingsTable({
  teams,
  sortBy,
  locale,
  t,
}: {
  teams: RankedTeam[];
  sortBy: TeamMetricKey;
  locale: Locale;
  t: Translate;
}) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <table className="w-full min-w-max border-separate border-spacing-0 text-sm">
        <thead>
          <tr className="text-xs text-white/50">
            <th className="sticky left-0 z-10 bg-ink-900 py-2 pr-3 text-left font-medium">{t("rankings.team")}</th>
            {TEAM_METRICS.map((m) => (
              <th key={m.key} scope="col" className="px-1 py-2 text-right font-medium">
                <Link
                  href={`?view=teams&sort=${m.key}`}
                  scroll={false}
                  aria-sort={m.key === sortBy ? "descending" : undefined}
                  title={t(`rankings.teamMetric.${m.key}.long`)}
                  className={cn(
                    "inline-block rounded-full px-2 py-1 whitespace-nowrap transition hover:bg-white/10 hover:text-white",
                    m.key === sortBy && "bg-court-500/20 text-court-300",
                  )}
                >
                  {t(`rankings.teamMetric.${m.key}.short`)}
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {teams.map((row) => (
            <tr key={row.team.id} className="group">
              <th
                scope="row"
                className="sticky left-0 z-10 border-t border-white/5 bg-ink-900 py-1.5 pr-3 text-left font-medium group-hover:bg-ink-800"
              >
                <Link
                  href={localePath(locale, `/teams/${row.team.id}`)}
                  className="flex items-center gap-2 hover:text-court-300"
                >
                  <span className="w-5 text-right text-xs text-white/40 tabular-nums">{row.cells[sortBy]?.rank}</span>
                  <TeamLogo src={row.team.logo} name={row.team.name} size={22} />
                  <span className="whitespace-nowrap">{teamName(row.team, locale, true)}</span>
                </Link>
              </th>
              {TEAM_METRICS.map((m) => {
                const cell = row.cells[m.key];
                return (
                  <td
                    key={m.key}
                    className={cn(
                      "border-t border-white/5 px-3 py-1.5 text-right whitespace-nowrap tabular-nums group-hover:bg-white/[0.03]",
                      m.key === sortBy && "bg-court-500/[0.06]",
                    )}
                  >
                    {cell ? (
                      <>
                        <span className="font-semibold">{formatMetric(cell.value, m.format)}</span>
                        <span
                          className={cn("ml-1.5 inline-block w-6 text-left text-xs", rankTone(cell.rank, teams.length))}
                        >
                          {cell.rank}
                        </span>
                      </>
                    ) : (
                      <span className="text-white/30">-</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
