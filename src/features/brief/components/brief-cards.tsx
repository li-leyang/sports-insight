import { Clapperboard, Flame, HeartPulse, Headphones, Newspaper, Star } from "lucide-react";
import type { RunStamp } from "../api";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { intlLocale, type Locale } from "@/i18n/config";
import { formatDay } from "@/lib/format";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { TimeAgo } from "@/components/ui/time-ago";
import { cn } from "@/lib/cn";
import type { Team } from "@/lib/nba/types";
import type { EpisodeView, InjuryView, StandoutView, StoryView } from "../api";
import { BriefSection, Tag } from "./section";
import { InjuryText, StoryList } from "./story-list";

const external = { target: "_blank", rel: "noopener noreferrer" } as const;
const playerLink = "font-semibold text-white hover:text-court-300";

/** 今日要点: the top stories. */
export function TopStoriesCard({
  stories,
  updatedAt,
  locale,
  t,
  more = true,
  className,
}: {
  stories: StoryView[];
  updatedAt?: RunStamp;
  locale: Locale;
  t: Translate;
  more?: boolean;
  className?: string;
}) {
  return (
    <BriefSection
      id="top-stories"
      className={className}
      title={t("brief.topStories")}
      icon={<Newspaper className="size-4" />}
      updatedAt={updatedAt}
      more={more ? { href: localePath(locale, "/news"), label: t("brief.allStories") } : undefined}
    >
      {stories.length ? (
        <>
          <StoryList stories={stories} locale={locale} t={t} />
          {locale === "zh" && (
            <p className="mt-4 text-xs text-white/40">
              {t(stories.some((s) => s.zh) ? "brief.translatedNote" : "brief.englishHeadlines")}
            </p>
          )}
        </>
      ) : (
        <EmptyState icon={<Newspaper />} title={t("brief.noStories")} body={t("brief.noStoriesBody")} />
      )}
    </BriefSection>
  );
}

/** 伤病: status changes first, then who is listed for today's games. */
export function InjuriesCard({
  view,
  slateOver,
  teams,
  updatedAt,
  locale,
  t,
}: {
  view: InjuryView;
  /** Today had games and they are all over. */
  slateOver: boolean;
  teams: Map<string, Team>;
  updatedAt?: RunStamp;
  locale: Locale;
  t: Translate;
}) {
  const date = (day: string) => formatDay(day, locale, { weekday: undefined });
  return (
    <BriefSection
      id="injuries"
      title={t("brief.injuries")}
      icon={<HeartPulse className="size-4" />}
      updatedAt={updatedAt}
      more={{ href: localePath(locale, "/news#injuries"), label: t("brief.fullInjuries") }}
    >
      <div className="grid gap-5">
        <div className="grid gap-2">
          <h3 className="text-xs font-semibold tracking-wide text-white/45 uppercase">{t("brief.changes")}</h3>
          {view.changes.length ? (
            <ul className="grid gap-2">
              {view.changes.map((c) => (
                <li key={`${c.player.id}:${c.at}`} className="flex items-start gap-2.5 text-sm">
                  <TeamLogo src={teams.get(c.teamId)?.logo} name={c.team} size={22} />
                  <span className="min-w-0 flex-1 leading-snug">
                    <Link href={localePath(locale, `/players/${c.player.id}`)} className={playerLink}>
                      {c.player.name}
                    </Link>{" "}
                    <span className="text-white/45">{c.team}</span>
                    <span className="block text-white/75">
                      <InjuryText line={c} t={t} />
                    </span>
                    {c.comment && (
                      <span className="mt-0.5 block text-xs text-white/45" lang="en">
                        {c.comment}
                      </span>
                    )}
                  </span>
                  <TimeAgo at={c.at} className="shrink-0 text-xs text-white/40" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-white/45">{t("brief.noChanges")}</p>
          )}
        </div>
        <div className="grid gap-2">
          <h3 className="text-xs font-semibold tracking-wide text-white/45 uppercase">{t("brief.tonight")}</h3>
          {view.games.length ? (
            <ul className="grid gap-2">
              {view.games.map((g) => (
                <li key={g.gameId} className="grid gap-3 rounded-2xl bg-white/[0.04] p-3 sm:grid-cols-2">
                  {g.teams.map((side) => (
                    <div key={side.id} className="grid gap-1">
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <TeamLogo src={teams.get(side.id)?.logo} name={side.name} size={20} />
                        {side.name}
                      </span>
                      {side.rows.length ? (
                        <ul className="grid gap-0.5 pl-7 text-[13px]">
                          {side.rows.slice(0, 6).map((r) => (
                            <li key={r.player.id} className="flex items-baseline justify-between gap-2">
                              <Link
                                href={localePath(locale, `/players/${r.player.id}`)}
                                className="truncate text-white/80 hover:text-court-300"
                              >
                                {r.player.name}
                                {r.part && <span className="text-white/40"> · {r.part}</span>}
                              </Link>
                              <span
                                className={cn(
                                  "shrink-0 text-xs font-medium",
                                  /Out|缺阵|报销|禁赛/.test(r.to ?? "") ? "text-rose-300" : "text-amber-300",
                                )}
                                title={r.returnDate ? t("brief.returns", { date: date(r.returnDate) }) : undefined}
                              >
                                {r.to}
                              </span>
                            </li>
                          ))}
                          {side.rows.length > 6 && <li className="text-xs text-white/40">+{side.rows.length - 6}</li>}
                        </ul>
                      ) : (
                        <p className="pl-7 text-[13px] text-white/40">{t("brief.nobodyListed")}</p>
                      )}
                    </div>
                  ))}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-white/45">{t(slateOver ? "brief.gamesOver" : "brief.noGamesTonight")}</p>
          )}
        </div>
      </div>
    </BriefSection>
  );
}

/** 昨晚最佳表现: Game Score leaders, with what stood out. */
export function LastNightCard({
  list,
  teams,
  updatedAt,
  locale,
  t,
}: {
  list: StandoutView[];
  teams: Map<string, Team>;
  updatedAt?: RunStamp;
  locale: Locale;
  t: Translate;
}) {
  return (
    <BriefSection
      id="last-night"
      title={t("brief.lastNight")}
      icon={<Star className="size-4" />}
      updatedAt={updatedAt}
      more={{ href: localePath(locale, "/rankings"), label: t("brief.allRankings") }}
    >
      {list.length ? (
        <ol className="grid gap-2 sm:grid-cols-2">
          {list.map((p) => {
            const l = p.line;
            const score = `${l.score[0]}-${l.score[1]}`;
            return (
              <li key={`${p.gameId}:${p.playerId}`} className="flex gap-3 rounded-2xl bg-white/[0.04] p-3">
                <TeamLogo src={teams.get(p.teamId)?.logo} name={p.team} size={28} />
                <div className="grid min-w-0 flex-1 gap-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <Link href={localePath(locale, `/players/${p.playerId}`)} className={cn(playerLink, "truncate")}>
                      {p.player.name}
                    </Link>
                    <span
                      className="shrink-0 text-xs text-white/45 tabular"
                      title={t("brief.gameScore", { n: p.gameScore })}
                    >
                      GmSc {p.gameScore.toFixed(1)}
                    </span>
                  </div>
                  <span className="text-sm font-semibold tabular">
                    {t("brief.line", { pts: l.pts, reb: l.reb, ast: l.ast })}
                  </span>
                  <span className="text-xs text-white/50 tabular">
                    {t("brief.shooting", { fgm: l.fgm, fga: l.fga })} · {t("brief.versus", { team: p.opponent })} ·{" "}
                    {t(l.won ? "brief.won" : "brief.lost", { score })}
                  </span>
                  {p.flags.length > 0 && (
                    <span className="flex flex-wrap gap-1">
                      {p.flags.map((f) => (
                        <Tag key={f} className="bg-gold-400/15 text-gold-400">
                          {t(`brief.flags.${f}`)}
                        </Tag>
                      ))}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="py-4 text-center text-white/45">{t("brief.noStandouts")}</p>
      )}
    </BriefSection>
  );
}

function length(seconds: number | undefined, t: Translate): string | undefined {
  if (!seconds) return undefined;
  const minutes = Math.round(seconds / 60);
  return minutes >= 60
    ? t("brief.hours", { h: Math.floor(minutes / 60), m: minutes % 60 })
    : t("brief.minutes", { n: minutes });
}

/** 值得一听/一看: new episodes of the shows in sources.ts, links only. */
export function ListenCard({
  episodes,
  updatedAt,
  locale,
  t,
  more = true,
}: {
  episodes: EpisodeView[];
  updatedAt?: RunStamp;
  locale: Locale;
  t: Translate;
  more?: boolean;
}) {
  const day = new Intl.DateTimeFormat(intlLocale[locale], { month: "short", day: "numeric" });
  return (
    <BriefSection
      id={more ? "listen" : undefined}
      title={t("brief.listen")}
      icon={<Headphones className="size-4" />}
      updatedAt={updatedAt}
      cadence="hours"
      more={more ? { href: localePath(locale, "/news#listen"), label: t("common.seeAll") } : undefined}
    >
      {episodes.length ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {episodes.map((e) => (
            <li key={e.id} className="flex gap-3 rounded-2xl bg-white/[0.04] p-3">
              <span
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-xl",
                  e.kind === "video" ? "bg-rose-400/15 text-rose-300" : "bg-violet-400/15 text-violet-300",
                )}
                aria-label={t(e.kind === "video" ? "brief.video" : "brief.podcast")}
              >
                {e.kind === "video" ? <Clapperboard className="size-4" /> : <Headphones className="size-4" />}
              </span>
              <div className="grid min-w-0 flex-1 gap-0.5">
                <a
                  href={e.url}
                  {...external}
                  className="line-clamp-2 text-sm leading-snug font-semibold hover:text-court-300"
                  lang="en"
                >
                  {e.title}
                </a>
                <span className="truncate text-xs text-white/50">
                  <a href={e.home} {...external} className="font-medium text-white/65 hover:text-court-300">
                    {e.show}
                  </a>
                  {" · "}
                  {day.format(new Date(e.publishedAt))}
                  {length(e.durationSeconds, t) && ` · ${length(e.durationSeconds, t)}`}
                </span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-4 text-center text-white/45">{t("brief.noEpisodes")}</p>
      )}
    </BriefSection>
  );
}

export interface XTrendsView {
  updatedAt: string;
  items: {
    title: string;
    url: string;
    rank: number;
    people: { id: string; name: string }[];
    teamNames: { id: string; name: string }[];
  }[];
}

/** X 热搜里的 NBA: the NBA names on X's US trends, from the Trending page's reading of trends24. */
export function XTrendsCard({ view, locale, t }: { view?: XTrendsView; locale: Locale; t: Translate }) {
  return (
    <BriefSection
      id="x-trends"
      title={t("brief.xTrends")}
      icon={<Flame className="size-4" />}
      updatedAt={view && { at: view.updatedAt, failed: false }}
      more={{ href: localePath(locale, "/trending"), label: t("brief.allTrends") }}
    >
      {view?.items.length ? (
        <ol className="grid gap-1.5">
          {view.items.slice(0, 6).map((i) => (
            <li key={i.title} className="flex items-baseline gap-2 text-sm">
              <span className="w-5 shrink-0 text-right text-xs text-white/40 tabular">{i.rank}</span>
              <a href={i.url} {...external} className="min-w-0 truncate font-semibold hover:text-court-300" lang="en">
                {i.title}
              </a>
              <span className="ml-auto flex shrink-0 gap-1">
                {[
                  ...i.people.map((p) => ({ ...p, href: `/players/${p.id}` })),
                  ...i.teamNames.map((x) => ({ ...x, href: `/teams/${x.id}` })),
                ]
                  .slice(0, 2)
                  .map((x) => (
                    <Link
                      key={x.href}
                      href={localePath(locale, x.href)}
                      className="max-w-28 truncate rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] text-white/60 hover:text-court-300"
                    >
                      {x.name}
                    </Link>
                  ))}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="py-2 text-sm text-white/45">{t("brief.noTrends")}</p>
      )}
    </BriefSection>
  );
}
