import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { cityName, teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { formatGameTime } from "@/lib/format";
import type { Game } from "@/lib/nba/types";
import { gameTimeZone } from "@/features/games/time";
import { TeamLogo } from "@/features/teams/components/team-logo";

/** League games for a day, used when she hasn't picked teams or isn't signed in. */
export function ScoreboardList({ games, locale, t }: { games: Game[]; locale: Locale; t: Translate }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {games.map((g) => {
        const status =
          g.state === "pre"
            ? formatGameTime(g.date, locale, gameTimeZone(g)).time
            : g.state === "post"
              ? t("today.final")
              : g.statusDetail;
        return (
          <li key={g.id} className="flex items-center gap-3 rounded-2xl bg-white/[0.04] p-3">
            <div className="grid flex-1 gap-2">
              {[g.away, g.home].map((s) => (
                <Link
                  key={s.team.id}
                  href={localePath(locale, `/teams/${s.team.id}`)}
                  className="flex items-center gap-2 hover:text-court-300"
                >
                  <TeamLogo src={s.team.logo} name={s.team.name} size={26} />
                  <span className="flex-1 truncate font-medium">{teamName(s.team, locale, true)}</span>
                  {g.state !== "pre" && (
                    <span className={`font-bold tabular ${s.winner ? "" : "text-white/50"}`}>{s.score}</span>
                  )}
                </Link>
              ))}
            </div>
            <div className="grid w-20 shrink-0 justify-items-end gap-1 text-right text-sm text-white/55">
              {status}
              {g.neutralSite && g.venue?.city && (
                <span className="max-w-full truncate text-xs text-gold-400" title={t("games.neutral")}>
                  {cityName(g.venue.city, locale)}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
