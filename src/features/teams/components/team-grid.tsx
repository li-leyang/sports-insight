import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Team } from "@/lib/nba/types";
import { TeamLogo } from "./team-logo";

export function TeamGrid({ teams, locale }: { teams: Team[]; locale: Locale }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      {teams.map((team) => (
        <li key={team.id}>
          <Link
            href={localePath(locale, `/teams/${team.id}`)}
            className="group relative flex h-full items-center gap-3 overflow-hidden rounded-3xl border border-white/8 bg-white/[0.04] p-3 transition hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.07]"
            style={{ ["--team" as string]: `#${team.color}` }}
          >
            <span className="absolute inset-y-0 left-0 w-1 bg-[var(--team)] opacity-80" aria-hidden />
            <TeamLogo
              src={team.logo}
              name={team.name}
              size={40}
              className="shrink-0 transition group-hover:scale-110"
            />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{teamName(team, locale, true)}</span>
              <span className="block truncate text-xs text-white/45">
                {locale === "zh" ? team.name : team.location}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
