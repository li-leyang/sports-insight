import { MapPin } from "lucide-react";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import { standingSummary, teamName } from "@/i18n/names";
import type { Translate } from "@/i18n/translator";
import type { TeamDetail } from "@/lib/nba/types";
import { TeamLogo } from "./team-logo";

export function TeamHero({
  team,
  locale,
  t,
  action,
}: {
  team: TeamDetail;
  locale: Locale;
  t: Translate;
  action?: ReactNode;
}) {
  return (
    <section
      className="relative overflow-hidden rounded-[2rem] p-6 sm:p-8"
      style={{
        background: `linear-gradient(135deg, #${team.color}cc, #${team.color}33 55%, transparent), rgb(255 255 255 / 0.03)`,
      }}
    >
      <div className="pointer-events-none absolute -top-10 -right-10 opacity-15 sm:opacity-25">
        <TeamLogo src={team.logo} name="" size={260} />
      </div>
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="grid size-24 shrink-0 place-items-center rounded-3xl bg-white/90 p-3 shadow-xl">
          <TeamLogo src={team.logo} name={team.name} size={72} />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{teamName(team, locale)}</h1>
          {locale === "zh" && <p className="text-white/60">{team.name}</p>}
          {team.standingSummary && (
            <p className="mt-1 text-white/80">{standingSummary(team.standingSummary, locale)}</p>
          )}
          {team.venue && (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-white/60">
              <MapPin className="size-4" /> {team.venue.name} · {team.venue.city}
            </p>
          )}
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
    </section>
  );
}
