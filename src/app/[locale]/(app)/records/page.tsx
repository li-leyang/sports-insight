import type { Metadata } from "next";
import { Suspense } from "react";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewTabs } from "@/components/ui/view-tabs";
import { dayIn, seasonEndYear } from "@/features/calendar/model";
import { allTimePlayer, headshotUrl } from "@/features/players/all-time";
import { CAREER_KEYS, getRecords } from "@/features/records/api";
import {
  BoardPicker,
  CareerBoard,
  Milestones,
  SingleGameRecords,
  type Who,
} from "@/features/records/components/record-boards";
import { TeamRecordGroups } from "@/features/records/components/team-record-groups";
import type { CareerKey } from "@/features/records/model";
import { teamRecords } from "@/features/records/team-records";
import { teamName } from "@/i18n/names";
import { playerName } from "@/i18n/player-names";
import { getLocale, getT } from "@/i18n/server";
import { getTeams } from "@/lib/espn/client";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("recordsPage.title") };
}

type View = "players" | "teams";
const VIEWS: View[] = ["players", "teams"];

export default async function RecordsPage({ searchParams }: PageProps<"/[locale]/records">) {
  const t = await getT();
  return (
    <div>
      <PageHeader title={t("recordsPage.title")} subtitle={t("recordsPage.subtitle")} />
      <Suspense fallback={<Skeleton className="h-[640px] rounded-[var(--radius-card)]" />}>
        <RecordsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function RecordsContent({ searchParams }: Pick<PageProps<"/[locale]/records">, "searchParams">) {
  const params = await searchParams;
  const view: View = VIEWS.find((v) => v === params.view) ?? "players";
  const board = CAREER_KEYS.find((k) => k === params.board) ?? "points";
  const t = await getT();
  return (
    <div className="grid grid-cols-1 gap-5">
      <ViewTabs
        label={t("recordsPage.title")}
        tabs={VIEWS.map((v) => ({ href: `?view=${v}`, label: t(`recordsPage.${v}`), current: v === view }))}
      />
      {view === "players" ? <PlayerRecords board={board} /> : <TeamRecords />}
    </div>
  );
}

/** All-time records: this season's milestones, one career board at a time, and single-game records. */
async function PlayerRecords({ board }: { board: CareerKey }) {
  const tz = await getTimeZone(); // request time, so the clock can be read
  const [records, locale, t, teams] = await Promise.all([
    getRecords(dayIn(new Date().toISOString(), tz)),
    getLocale(),
    getT(),
    getTeams(),
  ]);
  const teamById = new Map(teams.map((x) => [x.id, x]));
  const who: Who = (entry) => {
    const listed = entry.espnId ? allTimePlayer(entry.espnId) : undefined;
    return {
      name: entry.espnId ? playerName({ id: entry.espnId, name: entry.name }, locale) : entry.name,
      photo: entry.espnId && listed?.photo ? headshotUrl(entry.espnId) : undefined,
    };
  };
  const shown = records.career.find((b) => b.key === board) ?? records.career[0];
  return (
    // One explicit column: an implicit one grows to fit its widest content on phones.
    <div className="grid grid-cols-1 gap-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <p className="text-sm text-white/55">{t("records.hint")}</p>
        {records.sources.liveAt && (
          <FreshnessStamp at={records.sources.liveAt} cadence="hours" source={t("sources.espn")} />
        )}
      </div>
      <Milestones
        passes={records.passes}
        next={records.next}
        season={records.season}
        who={who}
        team={(id) => {
          const found = teamById.get(id);
          return found && { name: teamName(found, locale, true), logo: found.logo };
        }}
        locale={locale}
        t={t}
      />
      <section className="grid grid-cols-1 gap-4">
        <h2 className="text-xl font-bold">{t("records.careerTitle")}</h2>
        <BoardPicker keys={records.career.map((b) => b.key)} current={shown.key} t={t} />
        <CareerBoard board={shown} sources={records.sources} who={who} locale={locale} t={t} />
      </section>
      <section className="grid grid-cols-1 gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="text-xl font-bold">{t("records.singleGameTitle")}</h2>
          {records.sources.gamesCheckedAt && (
            <FreshnessStamp
              at={records.sources.gamesCheckedAt}
              cadence="minutes"
              verb="checked"
              source={t("sources.espnBoxScores")}
            />
          )}
        </div>
        <SingleGameRecords boards={records.singleGame} who={who} locale={locale} t={t} />
        <div className="grid gap-1.5">
          <p className="text-xs text-white/40">{t("records.singleGameSource")}</p>
          {records.sources.snapshotAt && (
            <FreshnessStamp
              at={records.sources.snapshotAt}
              cadence="daily"
              verb="checked"
              failed={records.sources.snapshotFailed}
              source={t("sources.wikipedia")}
            />
          )}
        </div>
      </section>
    </div>
  );
}

/** The NBA's team records: seasons, streaks, margins, and the most in a game, half or quarter. */
async function TeamRecords() {
  const tz = await getTimeZone(); // request time, so the clock can be read
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  const { groups, fetchedAt, failed } = await teamRecords();
  const season = seasonEndYear(dayIn(new Date().toISOString(), tz));
  return (
    <TeamRecordGroups groups={groups} season={season} fetchedAt={fetchedAt} failed={failed} locale={locale} t={t} />
  );
}
