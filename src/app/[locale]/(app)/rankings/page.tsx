import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { allTimePlayer, headshotUrl } from "@/features/players/all-time";
import { playerName } from "@/i18n/player-names";
import { getLocale, getT } from "@/i18n/server";
import { cn } from "@/lib/cn";
import { CAREER_KEYS, getRecords } from "@/features/records/api";
import {
  BoardPicker,
  CareerBoard,
  Milestones,
  SingleGameRecords,
  type Who,
} from "@/features/records/components/record-boards";
import type { CareerKey } from "@/features/records/model";
import { dayIn, seasonEndYear } from "@/features/calendar/model";
import { TeamRecordGroups } from "@/features/records/components/team-record-groups";
import { teamRecords } from "@/features/records/team-records";
import { getTimeZone } from "@/lib/time-zone";
import { isSeasonPart, type SeasonPart } from "@/features/stats/api";
import { LeagueTable } from "@/features/stats/components/league-tables";
import { isWindow, type StatWindow } from "@/features/stats/model";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("rankings.title") };
}

type View = "teams" | "players" | "records" | "teamRecords";
const VIEWS: View[] = ["teams", "players", "records", "teamRecords"];

export default async function RankingsPage({ searchParams }: PageProps<"/[locale]/rankings">) {
  const t = await getT();
  return (
    <div>
      <PageHeader title={t("rankings.title")} subtitle={t("rankings.subtitle")} />
      <Suspense fallback={<Skeleton className="h-[640px] rounded-[var(--radius-card)]" />}>
        <RankingsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function RankingsContent({ searchParams }: Pick<PageProps<"/[locale]/rankings">, "searchParams">) {
  const params = await searchParams;
  const view: View = VIEWS.find((v) => v === params.view) ?? "teams";
  const board = CAREER_KEYS.find((k) => k === params.board) ?? "points";
  const part = isSeasonPart(params.part) ? params.part : "regular";
  const window = isWindow(params.last) ? params.last : "season";
  const t = await getT();
  return (
    <div className="grid grid-cols-1 gap-5">
      <nav
        aria-label={t("rankings.title")}
        className="flex w-fit max-w-full scroll-fade-x [scrollbar-width:none] gap-1 overflow-x-auto rounded-full bg-white/[0.06] p-1"
      >
        {VIEWS.map((v) => (
          <Link
            key={v}
            href={`?view=${v}`}
            scroll={false}
            aria-current={v === view ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition sm:px-5",
              v === view ? "bg-white text-ink-950" : "text-white/65 hover:text-white",
            )}
          >
            {t(`rankings.${v}`)}
          </Link>
        ))}
      </nav>
      {view === "teams" || view === "players" ? (
        <LeagueView kind={view} part={part} window={window} />
      ) : view === "records" ? (
        <RecordsView board={board} />
      ) : (
        <TeamRecordsView />
      )}
    </div>
  );
}

/** This season's teams or players, from the box scores, for the chosen part of the season and window. */
async function LeagueView({ kind, part, window }: { kind: "players" | "teams"; part: SeasonPart; window: StatWindow }) {
  const tz = await getTimeZone(); // request time, so the clock can be read
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  return (
    <LeagueTable
      kind={kind}
      part={part}
      window={window}
      today={dayIn(new Date().toISOString(), tz)}
      locale={locale}
      t={t}
    />
  );
}

/** All-time records: this season's milestones, one career board at a time, and single-game records. */
async function RecordsView({ board }: { board: CareerKey }) {
  const tz = await getTimeZone(); // request time, so the clock can be read
  const [records, locale, t] = await Promise.all([
    getRecords(dayIn(new Date().toISOString(), tz)),
    getLocale(),
    getT(),
  ]);
  const who: Who = (entry) => {
    const listed = entry.espnId ? allTimePlayer(entry.espnId) : undefined;
    return {
      name: entry.espnId ? playerName({ id: entry.espnId, name: entry.name }, locale) : entry.name,
      photo: entry.espnId && listed?.photo ? headshotUrl(entry.espnId) : undefined,
    };
  };
  const shown = records.career.find((b) => b.key === board) ?? records.career[0];
  return (
    <div className="grid gap-6">
      <p className="text-sm text-white/55">{t("records.hint")}</p>
      <Milestones climbs={records.climbs} next={records.next} season={records.season} who={who} locale={locale} t={t} />
      <section className="grid gap-4">
        <h2 className="text-xl font-bold">{t("records.careerTitle")}</h2>
        <BoardPicker keys={records.career.map((b) => b.key)} current={shown.key} t={t} />
        <CareerBoard board={shown} who={who} locale={locale} t={t} />
      </section>
      <section className="grid gap-4">
        <h2 className="text-xl font-bold">{t("records.singleGameTitle")}</h2>
        <SingleGameRecords boards={records.singleGame} who={who} locale={locale} t={t} />
      </section>
    </div>
  );
}

/** The NBA's team records: seasons, streaks, margins, and the most in a game, half or quarter. */
async function TeamRecordsView() {
  const tz = await getTimeZone(); // request time, so the clock can be read
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  const { groups, updated } = teamRecords();
  const season = seasonEndYear(dayIn(new Date().toISOString(), tz));
  return <TeamRecordGroups groups={groups} season={season} updated={updated} locale={locale} t={t} />;
}
