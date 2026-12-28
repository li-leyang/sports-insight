import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import { playerName } from "@/i18n/player-names";
import type { Translate } from "@/i18n/translator";
import type { Team } from "@/lib/nba/types";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { formatMoney } from "@/lib/format";
import type { TeamPayroll } from "../model";

/**
 * The 30 payrolls of a season, highest first, each with a bar against the highest, its player count (a link
 * to those players) and its highest-paid player. Phones show rank, team and payroll.
 */
export function TeamPayrollTable({
  payrolls,
  season,
  teams,
  locale,
  t,
}: {
  payrolls: TeamPayroll[];
  season: number;
  teams: Map<string, Team>;
  locale: Locale;
  t: Translate;
}) {
  const highest = payrolls[0]?.payroll ?? 1;
  const th = "pb-2 text-left text-xs font-medium text-white/45";
  return (
    <table className="w-full table-fixed text-sm">
      <thead>
        <tr>
          <th className={`${th} w-10`}>{t("salaries.rank")}</th>
          <th className={th}>{t("salaries.team")}</th>
          <th className={`${th} w-32 text-right sm:w-56 sm:text-left`}>{t("salaries.payroll")}</th>
          <th className={`${th} hidden w-14 text-right sm:table-cell`}>{t("salaries.count")}</th>
          <th className={`${th} hidden w-64 pl-6 lg:table-cell`}>{t("salaries.topPaid")}</th>
        </tr>
      </thead>
      <tbody>
        {payrolls.map((p) => {
          const team = teams.get(p.team);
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
              </td>
              <td className="py-2.5">
                <div className="grid gap-1">
                  <span className="text-right font-semibold tabular-nums sm:text-left">
                    {formatMoney(p.payroll, locale)}
                  </span>
                  <span aria-hidden className="hidden h-1 rounded-full bg-white/[0.06] sm:block">
                    <span
                      className="block h-full rounded-full bg-court-400/70"
                      style={{ width: `${(p.payroll / highest) * 100}%` }}
                    />
                  </span>
                </div>
              </td>
              <td className="hidden py-2.5 text-right tabular-nums sm:table-cell">
                <Link
                  href={`?season=${season}&view=players&team=${p.team}`}
                  className="text-white/70 hover:text-court-300"
                >
                  {p.players}
                </Link>
              </td>
              <td className="hidden truncate py-2.5 pl-6 text-white/70 lg:table-cell">
                <Link href={localePath(locale, `/players/${p.top.id}`)} className="text-white hover:text-court-300">
                  {playerName({ id: p.top.id, name: p.top.name }, locale)}
                </Link>{" "}
                <span className="text-white/45 tabular-nums">{formatMoney(p.top.salary, locale)}</span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
