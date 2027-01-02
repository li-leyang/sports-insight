import { ExternalLink, HeartPulse } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { PageHeader } from "@/components/ui/page-header";
import { ShowMore } from "@/components/ui/show-more";
import { Skeleton } from "@/components/ui/skeleton";
import { fullInjuryList, injuryChangeList, updatedTimes } from "@/features/brief/api";
import { ChangeRow } from "@/features/brief/components/brief-cards";
import { type BrowserTeam, InjuryBrowser } from "@/features/brief/components/injury-browser";
import { intlLocale } from "@/i18n/config";
import { teamExtra } from "@/i18n/names";
import { playerEnName } from "@/i18n/player-names";
import { getLocale, getT } from "@/i18n/server";
import { getTeams } from "@/lib/espn/client";
import { formatDay } from "@/lib/format";
import { getTimeZone } from "@/lib/time-zone";
import { dateTimeFormat } from "@/lib/intl";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("injuries.title") };
}

/** Changes shown before "show all". */
const CHANGES_SHOWN = 8;

const ESPN_INJURIES = "https://www.espn.com/nba/injuries";

/**
 * 完整伤病名单: ESPN's whole injury list, team by team, with a search, and the changes of the last 48 hours. Not
 * in the navigation: Today's injury card and News link here.
 */
export default async function InjuriesPage({ searchParams }: PageProps<"/[locale]/injuries">) {
  const t = await getT();
  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title={t("injuries.title")} subtitle={t("injuries.subtitle")} className="mb-0" />
      <Suspense fallback={<Skeleton className="h-[40rem]" />}>
        <Report searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Report({ searchParams }: Pick<PageProps<"/[locale]/injuries">, "searchParams">) {
  const [params, t, locale, teams, times, tz] = await Promise.all([
    searchParams,
    getT(),
    getLocale(),
    getTeams(),
    updatedTimes(),
    getTimeZone(),
  ]);
  const [list, { changes, historySince }] = await Promise.all([fullInjuryList(locale), injuryChangeList(locale)]);
  const byId = new Map(teams.map((x) => [x.id, x]));
  const date = (day: string) => formatDay(day, locale, { weekday: undefined });
  const browser: BrowserTeam[] = list.map((team) => {
    const espn = byId.get(team.id);
    return {
      id: team.id,
      name: team.name,
      logo: espn?.logo,
      updatedAt: team.updatedAt,
      search: [team.name, espn?.name, teamExtra(team.id)?.zh, teamExtra(team.id)?.enShort].filter(Boolean).join(" "),
      rows: team.rows.map((r) => ({
        id: r.player.id,
        name: r.player.name,
        part: r.part,
        status: r.to,
        out: /Out|缺阵|报销|禁赛/.test(r.to ?? ""),
        returns: r.returnDate ? t("brief.returns", { date: date(r.returnDate) }) : undefined,
        search: [r.player.name, playerEnName(r.player.id)].filter(Boolean).join(" "),
      })),
    };
  });
  const since =
    historySince &&
    dateTimeFormat(intlLocale[locale], {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: tz,
    }).format(new Date(historySince));
  const team = Array.isArray(params.team) ? params.team[0] : params.team;
  const changeList = (part: typeof changes) => (
    <ul className="grid gap-2.5">
      {part.map((c) => (
        <ChangeRow key={`${c.player.id}:${c.at}`} c={c} teams={byId} locale={locale} t={t} />
      ))}
    </ul>
  );

  return (
    <>
      <div className="-mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {times.newsStamp && (
          <FreshnessStamp
            at={times.newsStamp.at}
            cadence="minutes"
            failed={times.newsStamp.failed}
            source={t("sources.espn")}
          />
        )}
        <a
          href={ESPN_INJURIES}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 font-medium text-court-300 hover:text-court-400"
        >
          {t("brief.injuryReport")}
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </div>
      <Card id="changes" role="region" aria-label={t("brief.recentChanges")} className="scroll-mt-4 lg:scroll-mt-6">
        <CardHeader title={t("brief.recentChanges")} icon={<HeartPulse className="size-4" />} />
        {changes.length ? (
          <ShowMore
            rest={changes.length > CHANGES_SHOWN ? changeList(changes.slice(CHANGES_SHOWN)) : undefined}
            more={t("common.showAllCount", { n: changes.length })}
            less={t("common.showLess")}
            gap="gap-2.5"
          >
            {changeList(changes.slice(0, CHANGES_SHOWN))}
          </ShowMore>
        ) : (
          <p className="text-sm text-white/45">{t("brief.noChangesWindow")}</p>
        )}
        {since && <p className="mt-3 text-xs text-white/40">{t("brief.historySince", { time: since })}</p>}
      </Card>
      <InjuryBrowser teams={browser} initialTeam={team} />
    </>
  );
}
