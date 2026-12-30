import { HeartPulse } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { ShowMore } from "@/components/ui/show-more";
import { Skeleton } from "@/components/ui/skeleton";
import { TimeAgo } from "@/components/ui/time-ago";
import { dayIn } from "@/features/calendar/model";
import {
  commentators,
  fullInjuryList,
  type InjuryTeam,
  newEpisodes,
  newsDigest,
  topStories,
  updatedTimes,
} from "@/features/brief/api";
import { ListenCard, TopStoriesCard } from "@/features/brief/components/brief-cards";
import { CommentatorsCard } from "@/features/brief/components/commentators-card";
import { type ContentsEntry, NewsContents } from "@/features/brief/components/news-contents";
import { BriefSection } from "@/features/brief/components/section";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { recentTransactions } from "@/features/transactions/api";
import { TransactionsCard } from "@/features/transactions/components/transactions-card";
import type { Locale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import type { Translate } from "@/i18n/translator";
import { getTeams } from "@/lib/espn/client";
import { cn } from "@/lib/cn";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("brief.title") };
}

/** How many stories the page lists. */
const STORIES = 40;
/** The trades and signings of the last two weeks, as Today has them. */
const MOVE_DAYS = 14;
/** Injury rows shown before "show all": whole teams, until at least this many players. */
const INJURY_ROWS = 6;
/** Moves shown before "show all" (a day is never split). */
const MOVES_SHOWN = 6;

/**
 * Where a section stops when the contents jump to it: on phones and tablets below the top bar and the contents
 * row, which both stay on screen (news-contents.tsx): the page's scroll padding clears the bar (globals.css), this
 * the row; on desktop, neither stays.
 */
const SECTION_SCROLL_MARGIN = "scroll-mt-12 lg:scroll-mt-6";

/** The week's takes, read once for both the contents' count and the section. */
const weekTakes = cache((locale: Locale) => commentators(locale, { days: 7, people: 20, perPerson: 6 }));

/** How many moves the last two weeks had, in her time zone: for the contents (the card reads the same, cached). */
const recentMoveCount = cache(async () => {
  await connection();
  const tz = await getTimeZone();
  const now = Date.now();
  const today = dayIn(new Date(now).toISOString(), tz);
  const since = dayIn(new Date(now - (MOVE_DAYS - 1) * 86_400_000).toISOString(), tz);
  return (await recentTransactions(today, since)).length;
});

/**
 * The whole brief: every story of the last two days, the week's commentators' takes, ESPN's whole injury list,
 * the last two weeks' trades and signings, and the week's episodes, with contents to jump between them.
 */
export default async function NewsPage() {
  const t = await getT();
  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title={t("brief.title")} subtitle={t("brief.description")} className="mb-0" />
      <Suspense fallback={<NewsContents entries={contentsEntries(t)} label={t("brief.contents")} />}>
        <Contents />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-[40rem]" />}>
        <Stories />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Commentators />
      </Suspense>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Injuries />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-96" />}>
          <TransactionsCard
            id="moves"
            days={MOVE_DAYS}
            shown={MOVES_SHOWN}
            title={t("brief.moves")}
            className={SECTION_SCROLL_MARGIN}
          />
        </Suspense>
      </div>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Episodes />
      </Suspense>
    </div>
  );
}

/** The sections in page order, with their counts when known. */
function contentsEntries(t: Translate, counts: Partial<Record<string, number>> = {}): ContentsEntry[] {
  return (
    [
      ["top-stories", t("brief.toc.news")],
      ["commentators", t("brief.toc.commentators")],
      ["injuries", t("brief.toc.injuries")],
      ["moves", t("brief.toc.moves")],
      ["listen", t("brief.toc.listen")],
    ] as const
  ).map(([id, label]) => ({ id, label, count: counts[id] }));
}

async function Contents() {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  // Each read once per request and shared with its section, so the counts cost no extra reads.
  const [stories, takes, injuries, moves, episodes] = await Promise.all([
    topStories(locale, STORIES),
    weekTakes(locale),
    fullInjuryList(locale),
    recentMoveCount().catch(() => undefined),
    newEpisodes(30, false),
  ]);
  const counts = {
    "top-stories": stories.length,
    commentators: takes.groups.reduce((n, g) => n + g.takes.length, 0),
    injuries: injuries.reduce((n, team) => n + team.rows.length, 0),
    moves,
    listen: episodes.length,
  };
  return <NewsContents entries={contentsEntries(t, counts)} label={t("brief.contents")} />;
}

async function Stories() {
  await connection();
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const [stories, digest, times] = await Promise.all([topStories(locale, STORIES), newsDigest(locale), updatedTimes()]);
  return (
    <TopStoriesCard
      stories={stories}
      digest={digest}
      updatedAt={times.newsStamp}
      locale={locale}
      t={t}
      more={false}
      className={SECTION_SCROLL_MARGIN}
    />
  );
}

/** Every commentator's takes of the week. */
async function Commentators() {
  const [t, locale, times] = await Promise.all([getT(), getLocale(), updatedTimes()]);
  const view = await weekTakes(locale);
  return (
    <CommentatorsCard
      view={view}
      updatedAt={times.takesStamp}
      locale={locale}
      t={t}
      more={false}
      className={SECTION_SCROLL_MARGIN}
    />
  );
}

/** How many teams show before "show all": whole teams, until at least `rows` players. */
function firstTeams(list: InjuryTeam[], rows: number): number {
  let shown = 0;
  let n = 0;
  while (n < list.length && shown < rows) shown += list[n++].rows.length;
  return n;
}

async function Injuries() {
  const [t, locale, teams, times] = await Promise.all([getT(), getLocale(), getTeams(), updatedTimes()]);
  const list = await fullInjuryList(locale);
  const logos = new Map(teams.map((x) => [x.id, x.logo]));
  const players = list.reduce((n, team) => n + team.rows.length, 0);
  const cut = firstTeams(list, INJURY_ROWS);
  const teamList = (part: InjuryTeam[]) => (
    <ul className="grid gap-4">
      {part.map((team) => (
        <li key={team.id} className="grid gap-1">
          <div className="flex items-center justify-between gap-2">
            <Link
              href={localePath(locale, `/teams/${team.id}`)}
              className="flex min-w-0 items-center gap-2 text-sm font-semibold hover:text-court-300"
            >
              <TeamLogo src={logos.get(team.id)} name={team.name} size={20} />
              <span className="truncate">{team.name}</span>
            </Link>
            {/* When ESPN last updated the team's list: the most recently updated come first. */}
            {team.updatedAt && <TimeAgo at={team.updatedAt} className="shrink-0 text-xs text-white/40" />}
          </div>
          <ul className="grid gap-0.5 pl-7 text-[13px]">
            {team.rows.map((r) => (
              <li key={r.player.id} className="flex items-baseline justify-between gap-2">
                <Link
                  href={localePath(locale, `/players/${r.player.id}`)}
                  className="min-w-0 truncate text-white/80 hover:text-court-300"
                >
                  {r.player.name}
                  {r.part && <span className="text-white/40"> · {r.part}</span>}
                </Link>
                <span
                  className={cn(
                    "shrink-0 text-xs font-medium",
                    /Out|缺阵|报销|禁赛/.test(r.to ?? "") ? "text-rose-300" : "text-amber-300",
                  )}
                >
                  {r.to}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
  return (
    <BriefSection
      id="injuries"
      title={t("brief.fullInjuries")}
      icon={<HeartPulse className="size-4" />}
      updatedAt={times.newsStamp}
      more={{ href: localePath(locale, "/injuries"), label: t("brief.fullListCount", { n: players }) }}
      className={SECTION_SCROLL_MARGIN}
    >
      {list.length ? (
        <ShowMore
          rest={cut < list.length ? teamList(list.slice(cut)) : undefined}
          more={t("common.showAllCount", { n: players })}
          less={t("common.showLess")}
        >
          {teamList(list.slice(0, cut))}
        </ShowMore>
      ) : (
        <p className="py-4 text-center text-white/45">{t("brief.nobodyListed")}</p>
      )}
    </BriefSection>
  );
}

async function Episodes() {
  const [t, locale, times] = await Promise.all([getT(), getLocale(), updatedTimes()]);
  return (
    <div id="listen" className={SECTION_SCROLL_MARGIN}>
      <ListenCard
        episodes={await newEpisodes(30, false)}
        updatedAt={times.mediaStamp}
        locale={locale}
        t={t}
        more={false}
      />
    </div>
  );
}
