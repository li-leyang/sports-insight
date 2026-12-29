import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import { playerName } from "@/i18n/player-names";
import type { Translate } from "@/i18n/translator";
import type { Team } from "@/lib/nba/types";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { formatMoney } from "@/lib/format";
import { type CapLevels, capPosition, type TeamPayroll } from "../model";
import { CapBadge, capDistance, LINE_TICK, TICKED_LINES } from "./cap-position";

/**
 * The 30 payrolls of a season, highest first, each with a bar, its player count (a link to those players) and
 * its highest-paid player. With the season's cap lines, the bars share a scale that marks them, and each team
 * shows where it sits (over the cap, the tax, an apron) and how far it is from the next line. Phones show
 * rank, team (with its position under it) and payroll.
 */
export function TeamPayrollTable({
  payrolls,
  season,
  levels,
  teams,
  locale,
  t,
}: {
  payrolls: TeamPayroll[];
  season: number;
  levels?: CapLevels;
  teams: Map<string, Team>;
  locale: Locale;
  t: Translate;
}) {
  // With the lines, the bars start just under the lowest payroll, so the few million between lines show; room
  // past the highest line keeps a team just over it clear of the mark. Without them, from zero.
  const highest = Math.max(payrolls[0]?.payroll ?? 1, levels ? levels.secondApron * 1.03 : 0);
  const lowest = levels ? Math.min(payrolls.at(-1)?.payroll ?? 0, levels.cap) * 0.97 : 0;
  const at = (amount: number) => `${(Math.max(0, amount - lowest) / (highest - lowest)) * 100}%`;
  const th = "pb-2 text-left text-xs font-medium text-white/45";
  return (
    <table className="w-full table-fixed text-sm">
      <thead>
        <tr>
          <th className={`${th} w-10`}>{t("salaries.rank")}</th>
          <th className={th}>{t("salaries.team")}</th>
          <th className={`${th} w-32 text-right sm:w-48 sm:text-left lg:w-56`}>{t("salaries.payroll")}</th>
          {levels && <th className={`${th} hidden w-44 pl-5 md:table-cell`}>{t("salaries.cap.position")}</th>}
          <th className={`${th} hidden w-14 text-right sm:table-cell`}>{t("salaries.count")}</th>
          <th className={`${th} hidden w-60 pl-6 xl:table-cell`}>{t("salaries.topPaid")}</th>
        </tr>
      </thead>
      <tbody>
        {payrolls.map((p) => {
          const team = teams.get(p.team);
          const position = levels && capPosition(p.payroll, levels);
          return (
            <tr key={p.team} className="border-t border-white/[0.06]">
              <td className="py-2.5 text-white/55 tabular-nums">{p.rank}</td>
              <td className="py-2.5">
                <Link
                  href={localePath(locale, `/teams/${p.team}`)}
                  className="flex min-w-0 items-center gap-2.5 font-medium hover:text-court-300"
                >
                  <TeamLogo src={team?.logo} name="" size={24} />
                  {/* Phones: the short name, so the payroll keeps its room. */}
                  <span className="truncate sm:hidden">{team ? teamName(team, locale, true) : p.team}</span>
                  <span className="hidden truncate sm:inline">{team ? teamName(team, locale) : p.team}</span>
                </Link>
                {position && (
                  <div className="mt-1.5 pl-[34px] md:hidden">
                    <CapBadge over={position.over} t={t} />
                  </div>
                )}
              </td>
              <td className="py-2.5">
                <div className="grid gap-1">
                  <span className="text-right font-semibold tabular-nums sm:text-left">
                    {formatMoney(p.payroll, locale)}
                  </span>
                  <span aria-hidden className="relative hidden h-1 rounded-full bg-white/[0.06] sm:block">
                    <span className="block h-full rounded-full bg-court-400/70" style={{ width: at(p.payroll) }} />
                    {levels &&
                      TICKED_LINES.map((line) => (
                        <span
                          key={line}
                          className={`absolute -top-1 h-3 w-0.5 -translate-x-1/2 rounded-full ${LINE_TICK[line]}`}
                          style={{ left: at(levels[line]) }}
                        />
                      ))}
                  </span>
                  {p.deadMoney > 0 && (
                    <span className="text-right text-xs text-white/45 tabular-nums sm:text-left">
                      {t("salaries.cap.deadMoney", { amount: formatMoney(p.deadMoney, locale) })}
                    </span>
                  )}
                </div>
              </td>
              {levels && position && (
                <td className="hidden py-2.5 pl-5 md:table-cell">
                  <div className="grid justify-items-start gap-1">
                    <CapBadge over={position.over} t={t} />
                    <span className="text-xs text-white/45 tabular-nums">
                      {capDistance(position, p.payroll, levels, locale, t)}
                    </span>
                  </div>
                </td>
              )}
              <td className="hidden py-2.5 text-right tabular-nums sm:table-cell">
                <Link
                  href={`?season=${season}&view=players&team=${p.team}`}
                  className="text-white/70 hover:text-court-300"
                >
                  {p.players}
                </Link>
              </td>
              <td className="hidden truncate py-2.5 pl-6 text-white/70 xl:table-cell">
                {p.top ? (
                  <>
                    <Link href={localePath(locale, `/players/${p.top.id}`)} className="text-white hover:text-court-300">
                      {playerName({ id: p.top.id, name: p.top.name }, locale)}
                    </Link>{" "}
                    <span className="text-white/45 tabular-nums">{formatMoney(p.top.salary, locale)}</span>
                  </>
                ) : (
                  <span className="text-white/35">-</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
