import { HeartPulse } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { commentators, fullInjuryList, newEpisodes, topStories, updatedTimes } from "@/features/brief/api";
import { ListenCard, TopStoriesCard } from "@/features/brief/components/brief-cards";
import { CommentatorsCard } from "@/features/brief/components/commentators-card";
import { BriefSection } from "@/features/brief/components/section";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import { getTeams } from "@/lib/espn/client";
import { cn } from "@/lib/cn";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("brief.title") };
}

/**
 * The whole brief: every story of the last two days, the week's commentators' takes, ESPN's whole injury list,
 * and the week's episodes.
 */
export default async function NewsPage() {
  const t = await getT();
  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title={t("brief.title")} subtitle={t("brief.description")} className="mb-0" />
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
          <Episodes />
        </Suspense>
      </div>
    </div>
  );
}

async function Stories() {
  await connection();
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const [stories, times] = await Promise.all([topStories(locale, 40), updatedTimes()]);
  return (
    <TopStoriesCard
      stories={stories}
      updatedAt={times.newsStamp}
      locale={locale}
      t={t}

      more={false}
    />
  );
}

/** Every commentator's takes of the week. */
async function Commentators() {
  const [t, locale, times] = await Promise.all([getT(), getLocale(), updatedTimes()]);
  const view = await commentators(locale, { days: 7, people: 20, perPerson: 6 });
  return <CommentatorsCard view={view} updatedAt={times.takesStamp} locale={locale} t={t} more={false} />;
}

async function Injuries() {
  const [t, locale, teams, times] = await Promise.all([getT(), getLocale(), getTeams(), updatedTimes()]);
  const list = await fullInjuryList(locale);
  const logos = new Map(teams.map((x) => [x.id, x.logo]));
  return (
    <BriefSection
      id="injuries"
      title={t("brief.fullInjuries")}
      icon={<HeartPulse className="size-4" />}
      updatedAt={times.newsStamp}
      more={{ href: "https://www.espn.com/nba/injuries", label: t("brief.injuryReport"), external: true }}
    >
      {list.length ? (
        <ul className="grid gap-4">
          {list.map((team) => (
            <li key={team.id} className="grid gap-1">
              <Link
                href={localePath(locale, `/teams/${team.id}`)}
                className="flex items-center gap-2 text-sm font-semibold hover:text-court-300"
              >
                <TeamLogo src={logos.get(team.id)} name={team.name} size={20} />
                {team.name}
              </Link>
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
      ) : (
        <p className="py-4 text-center text-white/45">{t("brief.nobodyListed")}</p>
      )}
    </BriefSection>
  );
}

async function Episodes() {
  const [t, locale, times] = await Promise.all([getT(), getLocale(), updatedTimes()]);
  return (
    <div id="listen" className="scroll-mt-24">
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
