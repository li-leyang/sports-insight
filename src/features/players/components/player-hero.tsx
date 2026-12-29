import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { intlLocale, type Locale } from "@/i18n/config";
import { franchiseName, injuryStatusName, positionName, teamName } from "@/i18n/names";
import { playerZhName } from "@/i18n/player-names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import type { PlayerDetail } from "@/lib/nba/types";
import { SocialLinks } from "@/components/ui/social-links";
import { playerAccounts } from "@/lib/social-accounts";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { NicknameList } from "@/features/nickname-list";
import { nicknames } from "@/features/nicknames";
import { countryName, flagEmoji, playerCountry } from "../country";

/** What the hero shows for a former player: their NBA years and the teams they played for. */
export interface FormerInfo {
  years?: string;
  teams: string[];
}

export function PlayerHero({
  player,
  former,
  locale,
  t,
  updated,
}: {
  player: PlayerDetail;
  former?: FormerInfo;
  locale: Locale;
  t: Translate;
  /** When ESPN's player page was read, under the details. */
  updated?: ReactNode;
}) {
  const color = player.team?.color ?? "2a3563";
  const zh = playerZhName(player.id);
  const primary = locale === "zh" && zh ? zh : player.name;
  const secondary = locale === "zh" && zh ? player.name : zh;
  const country = playerCountry(player.id, player.citizenship);
  const nicks = nicknames("player", player.id, locale);
  const social = playerAccounts(player.id);
  return (
    // Team colors behind white text: dark in either theme.
    <section
      data-theme="dark"
      className="relative overflow-hidden rounded-[2rem]"
      style={{
        background: `linear-gradient(135deg, #${color}dd, #${color}40 60%, transparent), color-mix(in oklab, var(--color-white) 3%, var(--color-ink-900))`,
      }}
    >
      <div className="relative flex flex-col sm:flex-row sm:items-end">
        {player.headshot && (
          <div className="relative mx-auto h-64 w-72 shrink-0 sm:mx-0 sm:h-72 sm:w-96">
            <Image
              src={player.headshot}
              alt={player.name}
              fill
              sizes="384px"
              preload
              className="object-contain object-bottom drop-shadow-2xl"
            />
          </div>
        )}
        <div className={player.headshot ? "min-w-0 flex-1 p-6 pt-0 sm:p-8 sm:pl-2" : "min-w-0 flex-1 p-6 sm:p-8"}>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {player.jersey && <span className="rounded-full bg-black/30 px-3 py-1 font-bold">#{player.jersey}</span>}
            {player.position && player.position !== "Not Available" && (
              <span className="rounded-full bg-black/30 px-3 py-1">{positionName(player.position, locale)}</span>
            )}
            {country && (
              <span className="rounded-full bg-black/30 px-3 py-1" title={t("player.country")}>
                <span aria-hidden className="mr-1.5">
                  {flagEmoji(country)}
                </span>
                <span className="sr-only">{t("player.country")}: </span>
                {countryName(country, intlLocale[locale])}
              </span>
            )}
            {former && (
              <span className="rounded-full bg-black/30 px-3 py-1">
                {[t("player.formerPlayer"), former.years].filter(Boolean).join(" · ")}
              </span>
            )}
            {player.injuryStatus && (
              <span className="rounded-full bg-rose-400/20 px-3 py-1 font-semibold text-rose-300">
                {t("player.injury")}: {injuryStatusName(player.injuryStatus, locale)}
              </span>
            )}
          </div>
          <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">{primary}</h1>
          {secondary && <p className="mt-1 text-lg text-white/65">{secondary}</p>}
          {nicks.length > 0 && (
            <p className="mt-2 text-sm text-white/80">
              <span className="mr-2 text-white/50">{t("player.nicknames")}</span>
              <NicknameList list={nicks} locale={locale} />
            </p>
          )}
          <p className="mt-3 flex flex-wrap gap-2 text-sm">
            <SocialLinks accounts={social} searchName={zh ?? player.name} t={t} />
          </p>
          {player.team && (
            <Link
              href={localePath(locale, `/teams/${player.team.id}`)}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-black/25 py-1.5 pr-4 pl-1.5 font-medium hover:bg-black/40"
            >
              <span className="grid size-8 place-items-center rounded-full bg-snow/90">
                <TeamLogo src={player.team.logo} name={player.team.name} size={24} />
              </span>
              {teamName(player.team, locale)}
            </Link>
          )}
          {former && former.teams.length > 0 && (
            <p className="mt-4 text-white/70">
              <span className="sr-only">{t("player.teams")}: </span>
              {former.teams.map((team) => franchiseName(team, locale)).join(" · ")}
            </p>
          )}
          {updated && <div className="mt-4">{updated}</div>}
        </div>
      </div>
    </section>
  );
}
