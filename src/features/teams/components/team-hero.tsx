import { MapPin } from "lucide-react";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import { divisionName, teamExtra, teamName, venueLine } from "@/i18n/names";
import type { Translate } from "@/i18n/translator";
import { ordinal } from "@/lib/format";
import type { TeamDetail, TeamRank } from "@/lib/nba/types";
import { NicknameList } from "@/features/nickname-list";
import { nicknames, regionalNames } from "@/features/nicknames";
import type { TeamOwnership } from "../owners";
import { OwnerLine } from "./ownership";
import { SocialLinks } from "@/components/ui/social-links";
import { teamAccounts } from "@/lib/social-accounts";
import { TeamLogo } from "./team-logo";

export function TeamHero({
  team,
  rank,
  ownership,
  locale,
  t,
  action,
  updated,
}: {
  team: TeamDetail;
  rank?: TeamRank;
  ownership?: TeamOwnership;
  locale: Locale;
  t: Translate;
  action?: ReactNode;
  /** When the record and ranks were read, under them. */
  updated?: ReactNode;
}) {
  const social = teamAccounts(team.id);
  // What fans call the team, and (in Chinese) its Hong Kong and Taiwan name.
  const names = [
    { label: t("team.nicknames"), list: nicknames("team", team.id, locale) },
    { label: t("team.regionalName"), list: locale === "zh" ? regionalNames(team.id) : [] },
  ].filter((n) => n.list.length > 0);
  return (
    // Team colors behind white text: dark in either theme.
    <section
      data-theme="dark"
      className="relative overflow-hidden rounded-[2rem] p-6 sm:p-8"
      style={{
        background: `linear-gradient(135deg, #${team.color}cc, #${team.color}33 55%, transparent), color-mix(in oklab, var(--color-white) 3%, var(--color-ink-900))`,
      }}
    >
      <div className="pointer-events-none absolute -top-10 -right-10 opacity-15 sm:opacity-25">
        <TeamLogo src={team.logo} name="" size={260} />
      </div>
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="grid size-24 shrink-0 place-items-center rounded-3xl bg-snow/90 p-3 shadow-xl">
          <TeamLogo src={team.logo} name={team.name} size={72} />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{teamName(team, locale)}</h1>
          {locale === "zh" && <p className="text-white/60">{team.name}</p>}
          {names.length > 0 && (
            <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/80">
              {names.map(({ label, list }) => (
                <span key={label}>
                  <span className="mr-2 text-white/50">{label}</span>
                  <NicknameList list={list} locale={locale} />
                </span>
              ))}
            </p>
          )}
          {rank && (
            <p className="mt-2 flex flex-wrap gap-2 text-sm font-semibold">
              <span className="rounded-full bg-black/30 px-3 py-1">
                {t("team.conferenceRank", {
                  rank: ordinal(rank.conferenceRank, locale),
                  conference: t(`explore.${rank.conference}`),
                })}
              </span>
              <span className="rounded-full bg-black/30 px-3 py-1">
                {t("team.divisionRank", {
                  rank: ordinal(rank.divisionRank, locale),
                  division: divisionName(rank.division, locale),
                })}
              </span>
            </p>
          )}
          <p className="mt-2 flex flex-wrap gap-2 text-sm">
            <SocialLinks accounts={social} searchName={teamExtra(team.id)?.zh ?? team.name} t={t} />
          </p>
          {team.venue && (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-white/60">
              <MapPin className="size-4" /> {venueLine(team.venue, locale)}
            </p>
          )}
          {ownership && <OwnerLine ownership={ownership} locale={locale} t={t} />}
        </div>
        {action}
      </div>
      {team.record && (
        <dl className="relative mt-6 grid grid-cols-3 gap-3">
          {[
            [t("team.record"), team.record.overall.summary],
            [t("team.home"), team.record.home?.summary],
            [t("team.road"), team.record.road?.summary],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-black/25 p-3 text-center backdrop-blur">
              <dt className="text-xs text-white/60">{label}</dt>
              <dd className="text-2xl font-bold tabular">{value ?? "-"}</dd>
            </div>
          ))}
        </dl>
      )}
      {updated && <div className="relative mt-3 flex justify-end">{updated}</div>}
    </section>
  );
}
