import { ChevronRight, Clapperboard, Flame, HeartPulse, Headphones, Newspaper, Sparkles, Star } from "lucide-react";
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
import type { ChangeLine, DigestView, EpisodeView, InjuryLine, InjuryView, StandoutView, StoryView } from "../api";
import { storyAnchor } from "../model";
import { BriefSection, foldOf, Tag } from "./section";
import { InjuryText, StoryList } from "./story-list";
import { dateTimeFormat } from "@/lib/intl";

const external = { target: "_blank", rel: "noopener noreferrer" } as const;
const playerLink = "font-semibold text-white hover:text-court-300";

/**
 * What the folded top stories say after their count: in Chinese the digest's first bullet, else the first story's
 * Chinese headline, else its English one; in English its headline.
 */
const foldedLead = (first: StoryView, digest: DigestView | undefined, locale: Locale) =>
  locale === "zh" ? (digest?.bullets[0]?.text ?? first.zh?.title ?? first.headline) : first.headline;

/** 今日要点: the top stories. */
export function TopStoriesCard({
  stories,
  updatedAt,
  locale,
  t,
  more = true,
  digest,
  folded,
  className,
}: {
  stories: StoryView[];
  /** The AI digest at the top (digest.ts), its bullets linking to their stories below or on News. */
  digest?: DigestView;
  updatedAt?: RunStamp;
  locale: Locale;
  t: Translate;
  more?: boolean;
  /** Foldable (Today), and whether she left it folded. */
  folded?: boolean;
  className?: string;
}) {
  return (
    <BriefSection
      id="top-stories"
      className={className}
      fold={foldOf(
        "top-stories",
        folded,
        stories.length ? [t("fold.stories", { n: stories.length }), foldedLead(stories[0], digest, locale)] : [],
      )}
      title={t("brief.topStories")}
      icon={<Newspaper className="size-4" />}
      updatedAt={updatedAt}
      more={more ? { href: localePath(locale, "/news"), label: t("brief.allStories") } : undefined}
    >
      {stories.length ? (
        <>
          {digest && <Digest digest={digest} shown={new Set(stories.map((s) => s.id))} locale={locale} t={t} />}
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

/**
 * The digest: a few bullets, each one story in a sentence, marked as AI with when it was written. A bullet links
 * to its story in the list below, or on News when this page doesn't list it.
 */
function Digest({
  digest,
  shown,
  locale,
  t,
}: {
  digest: DigestView;
  shown: ReadonlySet<string>;
  locale: Locale;
  t: Translate;
}) {
  return (
    <section
      aria-label={t("brief.digest")}
      lang={locale === "zh" ? "zh-CN" : "en"}
      className="mb-4 grid gap-2 rounded-2xl bg-court-500/[0.07] p-3.5 ring-1 ring-court-400/15 ring-inset sm:p-4"
    >
      <p className="flex items-center gap-1.5 text-xs text-white/50">
        <Sparkles className="size-3.5 text-court-300" aria-hidden />
        <span className="font-semibold text-court-300">{t("brief.aiDigest")}</span>
        <span aria-hidden>·</span>
        <TimeAgo at={digest.at} />
      </p>
      <ul className="grid gap-1.5">
        {digest.bullets.map((b) => {
          const anchor = `#${storyAnchor(b.storyId)}`;
          return (
            <li key={b.storyId} className="flex gap-2 text-[15px] leading-snug">
              <span aria-hidden className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-court-300/70" />
              <Link
                href={shown.has(b.storyId) ? anchor : `${localePath(locale, "/news")}${anchor}`}
                className="text-white/90 hover:text-court-300"
              >
                {b.text}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** A change's kind as a small tag: worse and new in red and amber, better and off in green. */
const CHANGE_TONE: Record<ChangeLine["kind"], string> = {
  worse: "bg-rose-400/15 text-rose-300",
  listed: "bg-amber-400/15 text-amber-300",
  better: "bg-emerald-400/15 text-emerald-300",
  cleared: "bg-emerald-400/15 text-emerald-300",
};

/** One change: who, his team, the injury, old status -> new, and when. */
export function ChangeRow({
  c,
  teams,
  locale,
  t,
}: {
  c: ChangeLine;
  teams: Map<string, Team>;
  locale: Locale;
  t: Translate;
}) {
  return (
    <li className="flex items-start gap-2.5 text-sm">
      <TeamLogo src={teams.get(c.teamId)?.logo} name={c.team} size={22} />
      <span className="min-w-0 flex-1 leading-snug">
        <Tag className={cn("mr-1.5 align-[1px]", CHANGE_TONE[c.kind])}>{t(`brief.changeKind.${c.kind}`)}</Tag>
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
  );
}

/** Players listed for one team: worst status first, at most `max`, the rest counted. */
function ListedRows({ rows, max, locale, t }: { rows: InjuryLine[]; max: number; locale: Locale; t: Translate }) {
  const date = (day: string) => formatDay(day, locale, { weekday: undefined });
  if (!rows.length) return <p className="pl-7 text-[13px] text-white/40">{t("brief.nobodyListed")}</p>;
  return (
    <ul className="grid gap-0.5 pl-7 text-[13px]">
      {rows.slice(0, max).map((r) => (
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
      {rows.length > max && <li className="text-xs text-white/40">+{rows.length - max}</li>}
    </ul>
  );
}

/** Players shown for each team of her games before "+N". */
const LISTED_PER_TEAM = 5;

/**
 * 伤病, focused: who is listed for both teams of her covered games (today's and the next), then the league's
 * changes of the last 48 hours that matter most to her, each with old status -> new and when. The whole list
 * is a page of its own (/injuries).
 */
export function InjuriesCard({
  view,
  teams,
  updatedAt,
  timeZone,
  locale,
  t,
  folded,
}: {
  view: InjuryView;
  teams: Map<string, Team>;
  updatedAt?: RunStamp;
  /** Hers, for the games' tip-off times. */
  timeZone: string;
  locale: Locale;
  t: Translate;
  folded?: boolean;
}) {
  const when = dateTimeFormat(intlLocale[locale], {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
  const mine = view.games.reduce((n, g) => n + g.teams.reduce((m, side) => m + side.rows.length, 0), 0);
  const since =
    view.historySince &&
    dateTimeFormat(intlLocale[locale], {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    }).format(new Date(view.historySince));
  return (
    <BriefSection
      id="injuries"
      title={t("brief.injuries")}
      icon={<HeartPulse className="size-4" />}
      updatedAt={updatedAt}
      more={{ href: localePath(locale, "/injuries"), label: t("brief.fullListCount", { n: view.listed }) }}
      fold={foldOf("injuries", folded, [t("fold.injuries", { changes: view.changeCount, mine })])}
    >
      <div className="grid gap-5">
        <section aria-label={t("brief.myGames")} className="grid gap-2">
          <h3 className="text-xs font-semibold tracking-wide text-white/45 uppercase">{t("brief.myGames")}</h3>
          {view.games.length ? (
            <ul className="grid gap-2">
              {view.games.map((g) => (
                <li key={g.gameId} className="grid gap-2 rounded-2xl bg-white/[0.04] p-3">
                  <span className="text-xs text-white/50">
                    {g.teams.map((side) => side.name).join(" @ ")} · {when.format(new Date(g.date))}
                  </span>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {g.teams.map((side) => (
                      <div key={side.id} className="grid content-start gap-1">
                        <span className="flex items-center gap-2 text-sm font-semibold">
                          <TeamLogo src={teams.get(side.id)?.logo} name={side.name} size={20} />
                          {side.name}
                        </span>
                        <ListedRows rows={side.rows} max={LISTED_PER_TEAM} locale={locale} t={t} />
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-white/45">{t("brief.noCoveredGames")}</p>
          )}
        </section>
        <section aria-label={t("brief.recentChanges")} className="grid gap-2">
          <h3 className="text-xs font-semibold tracking-wide text-white/45 uppercase">{t("brief.recentChanges")}</h3>
          {view.changes.length ? (
            <ul className="grid gap-2.5">
              {view.changes.map((c) => (
                <ChangeRow key={`${c.player.id}:${c.at}`} c={c} teams={teams} locale={locale} t={t} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-white/45">{t("brief.noChangesWindow")}</p>
          )}
          {since && <p className="text-xs text-white/40">{t("brief.historySince", { time: since })}</p>}
          {view.changeCount > view.changes.length && (
            <Link
              href={localePath(locale, "/injuries#changes")}
              className="flex items-center gap-0.5 text-sm font-medium text-court-300 hover:text-court-400"
            >
              {t("brief.moreChanges", { n: view.changeCount - view.changes.length })}
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          )}
        </section>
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
  folded,
}: {
  list: StandoutView[];
  teams: Map<string, Team>;
  updatedAt?: RunStamp;
  locale: Locale;
  t: Translate;
  folded?: boolean;
}) {
  const best = list[0];
  return (
    <BriefSection
      id="last-night"
      fold={foldOf(
        "last-night",
        folded,
        best
          ? [`${best.player.name} ${t("brief.line", { pts: best.line.pts, reb: best.line.reb, ast: best.line.ast })}`]
          : [],
      )}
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
  folded,
}: {
  episodes: EpisodeView[];
  updatedAt?: RunStamp;
  locale: Locale;
  t: Translate;
  more?: boolean;
  folded?: boolean;
}) {
  const day = dateTimeFormat(intlLocale[locale], { month: "short", day: "numeric" });
  return (
    <BriefSection
      id={more ? "listen" : undefined}
      fold={foldOf(
        "listen",
        folded,
        episodes.length
          ? [
              t("fold.episodes", { n: episodes.length }),
              [...new Set(episodes.map((e) => e.show))].slice(0, 3).join("、"),
            ]
          : [],
      )}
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
export function XTrendsCard({
  view,
  locale,
  t,
  folded,
}: {
  view?: XTrendsView;
  locale: Locale;
  t: Translate;
  folded?: boolean;
}) {
  return (
    <BriefSection
      id="x-trends"
      fold={foldOf("x-trends", folded, view?.items.slice(0, 3).map((i) => i.title) ?? [])}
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
