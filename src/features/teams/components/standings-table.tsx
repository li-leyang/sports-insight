import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import type { Standings } from "@/lib/nba/types";
import { TeamLogo } from "./team-logo";

export function StandingsTable({
  standings,
  locale,
  t,
  highlightTeamId,
}: {
  standings: Standings;
  locale: Locale;
  t: Translate;
  highlightTeamId?: string;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {standings.conferences.map((conf) => (
        <section key={conf.name} className="rounded-[var(--radius-card)] glass p-4 sm:p-5">
          <h3 className="mb-3 px-2 text-sm font-semibold tracking-wide text-white/60 uppercase">
            {conf.name.startsWith("East") ? t("explore.east") : t("explore.west")}
          </h3>
          <table className="w-full text-sm">
            <thead className="text-xs text-white/40">
              <tr>
                <th className="w-8 px-2 py-1 text-left font-medium">#</th>
                <th className="py-1 text-left font-medium" />
                <th className="px-2 py-1 text-right font-medium">W-L</th>
                <th className="hidden px-2 py-1 text-right font-medium sm:table-cell">{t("team.gamesBehind")}</th>
                <th className="px-2 py-1 text-right font-medium">{t("team.lastTen")}</th>
              </tr>
            </thead>
            <tbody>
              {conf.rows.map((row) => (
                <tr
                  key={row.team.id}
                  className={cn(
                    "border-t border-white/5",
                    row.seed === 6 && "border-b border-b-white/15",
                    row.seed === 10 && "border-b border-b-white/15",
                    row.team.id === highlightTeamId && "bg-white/8",
                  )}
                >
                  <td className="px-2 py-2 text-white/40 tabular">{row.seed}</td>
                  <td className="py-1">
                    <Link
                      href={localePath(locale, `/teams/${row.team.id}`)}
                      className="flex items-center gap-2 hover:text-court-300"
                    >
                      <TeamLogo src={row.team.logo} name={row.team.name} size={24} />
                      <span className="truncate font-medium">{teamName(row.team, locale, true)}</span>
                    </Link>
                  </td>
                  <td className="px-2 py-2 text-right font-semibold tabular">
                    {row.wins}-{row.losses}
                  </td>
                  <td className="hidden px-2 py-2 text-right text-white/60 tabular sm:table-cell">{row.gamesBehind}</td>
                  <td className="px-2 py-2 text-right text-white/60 tabular">{row.lastTen}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
