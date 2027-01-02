import { ArrowDownLeft, ArrowUpRight, FileSignature } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import type { Team } from "@/lib/nba/types";
import { TeamLogo } from "@/features/teams/components/team-logo";
import type { Stint } from "../career-path";
import {
  arrivalText,
  departureText,
  eraNames,
  monthOf,
  moveText,
  periodText,
  stintGames,
  teamNamer,
} from "../career-text";

/**
 * Every team he was with, newest first: the team (with its name at the time), the seasons and games, how he
 * arrived and left with the dates the notes give, and the new deals in between.
 */
export function CareerPath({ path, teams, locale, t }: { path: Stint[]; teams: Team[]; locale: Locale; t: Translate }) {
  const byId = new Map(teams.map((team) => [team.id, team]));
  const name = teamNamer(teams, locale);
  const dated = (text: string, day?: string) =>
    day ? t("player.path.dated", { how: text, date: monthOf(day, locale) }) : text;
  return (
    <div>
      <ol className="divide-y divide-white/5">
        {[...path].reverse().map((stint, i) => {
          const team = byId.get(stint.teamId);
          const arrival = arrivalText(stint.arrival, name, t);
          const departure = stint.departure && departureText(stint.departure, name, t);
          const games = stintGames(stint);
          const period = periodText(stint, locale, t);
          const era = eraNames(stint, team?.name, locale);
          return (
            <li
              key={`${stint.teamId}-${stint.start ?? stint.firstSeason ?? i}`}
              className="grid gap-x-6 gap-y-2 py-3.5 first:pt-0 last:pb-0 sm:grid-cols-[13rem_minmax(0,1fr)]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <TeamLogo src={team?.logo} name={name(stint.teamId)} size={36} className="shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Link
                      href={localePath(locale, `/teams/${stint.teamId}`)}
                      className="truncate font-semibold hover:underline"
                    >
                      {name(stint.teamId)}
                    </Link>
                    {stint.current && (
                      <span className="shrink-0 rounded-full bg-court-500/15 px-2 py-0.5 text-[11px] font-semibold text-court-300">
                        {t("player.path.current")}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-white/45 tabular">
                    {[period, games > 0 && t("player.path.games", { n: games })].filter(Boolean).join(" · ")}
                  </div>
                  {era.length > 0 && (
                    <div className="truncate text-xs text-white/35">
                      {t("player.path.era", { name: era.join(locale === "zh" ? "、" : ", ") })}
                    </div>
                  )}
                </div>
              </div>
              <ul className="grid content-center gap-1 pl-12 text-sm sm:pl-0">
                {arrival && (
                  <Line icon={<ArrowDownLeft className="size-3.5 text-mint-400" />}>{dated(arrival, stint.start)}</Line>
                )}
                {stint.moves.map((move) => (
                  <Line
                    key={`${move.date}-${move.how}`}
                    icon={<FileSignature className="size-3.5 text-white/40" />}
                    muted
                  >
                    {dated(moveText(move, t), move.date)}
                  </Line>
                ))}
                {departure && (
                  <Line icon={<ArrowUpRight className="size-3.5 text-rose-400" />}>{dated(departure, stint.end)}</Line>
                )}
              </ul>
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-xs text-white/40">{t("player.path.source")}</p>
    </div>
  );
}

function Line({ icon, muted, children }: { icon: ReactNode; muted?: boolean; children: ReactNode }) {
  return (
    <li className={cn("flex items-start gap-2", muted ? "text-white/55" : "text-white/85")}>
      <span className="mt-[3px] shrink-0">{icon}</span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}
