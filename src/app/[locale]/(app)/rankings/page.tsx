import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewTabs } from "@/components/ui/view-tabs";
import { dayIn } from "@/features/calendar/model";
import { isSeasonPart, type SeasonPart } from "@/features/stats/api";
import { LeagueTable } from "@/features/stats/components/league-tables";
import { isWindow, type StatWindow } from "@/features/stats/model";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("rankings.title") };
}

type View = "teams" | "players";
const VIEWS: View[] = ["teams", "players"];

/** Records used to be views of this page; old links and bookmarks go to the Records page. */
const MOVED: Record<string, string> = { records: "players", teamRecords: "teams" };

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
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  const moved = typeof params.view === "string" ? MOVED[params.view] : undefined;
  if (moved) {
    const board = typeof params.board === "string" ? `&board=${encodeURIComponent(params.board)}` : "";
    redirect(localePath(locale, `/records?view=${moved}${board}`));
  }
  const view: View = VIEWS.find((v) => v === params.view) ?? "teams";
  const part = isSeasonPart(params.part) ? params.part : "regular";
  const window = isWindow(params.last) ? params.last : "season";
  return (
    <div className="grid grid-cols-1 gap-5">
      <ViewTabs
        label={t("rankings.title")}
        tabs={VIEWS.map((v) => ({ href: `?view=${v}`, label: t(`rankings.${v}`), current: v === view }))}
      />
      <LeagueView kind={view} part={part} window={window} />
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
