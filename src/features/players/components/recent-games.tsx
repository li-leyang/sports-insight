import type { Locale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { intlLocale } from "@/i18n/config";
import type { PlayerGame } from "@/lib/nba/types";
import { TeamLogo } from "@/features/teams/components/team-logo";

export function RecentGames({ games, locale, t }: { games: PlayerGame[]; locale: Locale; t: Translate }) {
  const fmt = new Intl.DateTimeFormat(intlLocale[locale], {
    month: "numeric",
    day: "numeric",
    timeZone: "America/New_York",
  });
  return (
    <div className="-mx-2 overflow-x-auto">
      <table className="w-full min-w-[22rem] text-sm">
        <thead className="text-xs text-white/40">
          <tr>
            <th className="px-2 py-1 text-left font-medium" />
            <th className="px-2 py-1 text-right font-medium">{t("stats.ptsShort")}</th>
            <th className="px-2 py-1 text-right font-medium">{t("stats.rebShort")}</th>
            <th className="px-2 py-1 text-right font-medium">{t("stats.astShort")}</th>
            <th className="px-2 py-1 text-right font-medium">{t("stats.minutes")}</th>
          </tr>
        </thead>
        <tbody>
          {games.map((g) => (
            <tr key={g.gameId} className="border-t border-white/5">
              <td className="px-2 py-2.5">
                <div className="flex items-center gap-2">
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
                </div>
              </td>
              <td className="px-2 py-2.5 text-right text-base font-bold tabular">{g.stats.points ?? "-"}</td>
              <td className="px-2 py-2.5 text-right tabular">{g.stats.rebounds ?? "-"}</td>
              <td className="px-2 py-2.5 text-right tabular">{g.stats.assists ?? "-"}</td>
              <td className="px-2 py-2.5 text-right text-white/55 tabular">{g.stats.minutes ?? "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
