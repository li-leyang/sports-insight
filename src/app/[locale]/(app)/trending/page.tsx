import { ArrowUpRight, CircleSlash, Flame, Unplug } from "lucide-react";
import type { Metadata } from "next";
import { type ReactNode, Suspense } from "react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { allTimePlayer } from "@/features/players/all-time";
import { ShowMore } from "@/components/ui/show-more";
import { getStories, getTrending, type PlatformTrends, type Story, type TrendItem } from "@/features/trending/api";
import { type TopTrendRow, TopTrends } from "@/features/trending/components/top-trends";
import { type TrendRow, TrendRows, TrendingSeen } from "@/features/trending/components/trend-rows";
import type { StoredDigest, StoredTrend } from "@/features/trending/digest";
import { storedDigest } from "@/features/trending/digest-store";
import { PLATFORMS, platformOrder } from "@/features/trending/platforms";
import type { Locale } from "@/i18n/config";
import { teamName, venueLine } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import { playerName } from "@/i18n/player-names";
import { getLocale, getT } from "@/i18n/server";
import type { Translate } from "@/i18n/translator";
import { getAllPlayers, getTeams } from "@/lib/espn/client";
import { gameTimeZone } from "@/features/games/time";
import { modelName } from "@/lib/ai/model-name";
import { formatCompact, formatGameTime } from "@/lib/format";
import type { Game } from "@/lib/nba/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("trending.title") };
}

export default async function TrendingPage() {
  const t = await getT();
  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title={t("trending.title")} subtitle={t("trending.subtitle")} className="mb-0" />
      <Suspense
        fallback={
          <div className="grid gap-6 lg:grid-cols-2">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-80 rounded-[var(--radius-card)]" />
            ))}
          </div>
        }
      >
        <Trending />
      </Suspense>
    </div>
  );
}

/** Each list's first entries; the rest behind "show more". */
const FIRST_ROWS = 5;

async function Trending() {
  const [locale, t, teams, rostered, digest] = await Promise.all([
    getLocale(),
    getT(),
    getTeams(),
    getAllPlayers(),
    storedDigest(),
  ]);
  // Platforms with no NBA story right now, or that can't be read, have no card.
  const lists = (await getTrending(platformOrder(locale))).filter((l) => l.items.length > 0);
  const stories = await getStories(lists);
  const teamById = new Map(teams.map((x) => [x.id, x]));
  const names = new Map(rostered.map((p) => [p.id, p.name]));
  const nameOf = (id: string) => names.get(id) ?? allTimePlayer(id)?.en;
  const tags = (teamIds: string[], playerIds: string[]) => [
    ...teamIds.flatMap((id) => {
      const team = teamById.get(id);
      return team
        ? [{ href: localePath(locale, `/teams/${id}`), label: teamName(team, locale, true), logo: team.logo }]
        : [];
    }),
    ...playerIds.flatMap((id) => {
      const name = nameOf(id);
      return name ? [{ href: localePath(locale, `/players/${id}`), label: playerName({ id, name }, locale) }] : [];
    }),
  ];
  const row = (list: PlatformTrends, item: TrendItem): TrendRow => ({
    key: item.key,
    rank: item.rank,
    title: item.title,
    url: item.url,
    heat: heat(list.platform, item, locale, t),
    story: story(stories.get(item.key), nameOf, locale, t),
    detail: item.detail,
    tags: tags(item.teams, item.players),
  });
  return (
    <TrendingSeen keys={lists.flatMap((l) => l.items.map((i) => i.key))}>
      {digest && <Digest digest={digest} tags={tags} locale={locale} t={t} />}
      {/* Lists differ in length (Hupu's 20 threads, Baidu's none), so cards stack in two columns without gaps. */}
      <div className="gap-6 lg:columns-2 [&>*]:mb-6 [&>*]:break-inside-avoid">
        {lists.map((list) => (
          <PlatformCard
            key={list.platform}
            list={list}
            rows={list.items.map((i) => row(list, i))}
            locale={locale}
            t={t}
          />
        ))}
        <Missing t={t} reddit={lists.some((l) => l.platform === "reddit")} />
      </div>
    </TrendingSeen>
  );
}

/**
 * When, where and how, in the reader's language: "12月27日周六 · 当地 19:00", the arena and city, and the
 * score ("雷霆 119-102 火箭 · 已结束") with the named players' lines.
 */
function story(
  s: Story | undefined,
  nameOf: (id: string) => string | undefined,
  locale: Locale,
  t: Translate,
): TrendRow["story"] {
  if (!s) return undefined;
  const g = s.game;
  const { date, time } = formatGameTime(g.date, locale, gameTimeZone(g));
  const team = (side: Game["home"]) => teamName(side.team, locale, true);
  // The winner first once it's over; before and during, away at home.
  const [first, second] = g.state === "post" && g.home.winner ? [g.home, g.away] : [g.away, g.home];
  const how =
    g.state === "pre"
      ? `${team(g.away)} @ ${team(g.home)} · ${t("trending.story.upcoming")}`
      : `${team(first)} ${first.score ?? 0}-${second.score ?? 0} ${team(second)} · ${t(g.state === "in" ? "today.live" : "today.final")}`;
  const joiner = locale === "zh" ? " " : ", ";
  return {
    when: `${date} · ${time}`,
    where: g.venue ? venueLine(g.venue, locale) : undefined,
    how,
    lines: s.lines.map((l) => {
      const name = nameOf(l.playerId);
      const stats = [
        t("trending.story.line", { pts: l.pts, reb: l.reb, ast: l.ast }),
        l.stl >= 3 ? t("trending.story.stl", { n: l.stl }) : undefined,
        l.blk >= 3 ? t("trending.story.blk", { n: l.blk }) : undefined,
      ];
      return [name && playerName({ id: l.playerId, name }, locale), stats.filter(Boolean).join(joiner)]
        .filter(Boolean)
        .join(" ");
    }),
  };
}

/**
 * The trends that matter, as the news job last ranked and explained them: the first few, then the rest behind
 * "show more", each on every list it is on, with what happened.
 */
function Digest({
  digest,
  tags,
  locale,
  t,
}: {
  digest: StoredDigest;
  tags: (teams: string[], players: string[]) => TopTrendRow["tags"];
  locale: Locale;
  t: Translate;
}) {
  const row = (trend: StoredTrend): TopTrendRow => {
    const [lead] = trend.entries;
    const name = (p: StoredTrend["entries"][number]["platform"]) => PLATFORMS[p].name[locale];
    // One place per list: its best rank there, with its heat.
    const places = trend.entries.filter((e, i, all) => all.findIndex((o) => o.platform === e.platform) === i);
    return {
      id: trend.id,
      title: lead.title,
      url: lead.url,
      places: places.map((e) => {
        const h = heat(e.platform, e, locale, t);
        const count = trend.entries.filter((o) => o.platform === e.platform).length;
        return {
          key: e.key,
          label: [
            t("trending.top.place", { platform: name(e.platform), rank: e.rank }),
            count > 1 ? t("trending.top.threads", { n: count }) : h,
          ]
            .filter(Boolean)
            .join(" · "),
          color: PLATFORMS[e.platform].color,
        };
      }),
      also: trend.entries.slice(1).map((e) => ({
        key: e.key,
        title: e.title,
        url: e.url,
        platform: name(e.platform),
        color: PLATFORMS[e.platform].color,
      })),
      summary: trend.summary && {
        text: locale === "zh" ? trend.summary.zh : trend.summary.en,
        model: modelName(trend.summary.model),
      },
      unclear: !trend.summary && (!trend.anchor || trend.unclear),
      tags: tags(trend.teams.slice(0, 2), trend.players.slice(0, 3)),
      low: trend.low,
    };
  };
  return (
    <div className="mb-6">
      <TopTrends
        top={digest.trends.filter((x) => x.top).map(row)}
        rest={digest.trends.filter((x) => !x.top).map(row)}
        at={digest.at}
        t={t}
      />
    </div>
  );
}

function heat(
  platform: PlatformTrends["platform"],
  item: { heat?: number; heatPlus?: boolean },
  locale: Locale,
  t: Translate,
): string | undefined {
  if (item.heat === undefined) return undefined;
  const n = formatCompact(item.heat, locale) + (item.heatPlus ? "+" : "");
  const kind = PLATFORMS[platform].heat;
  return kind && kind !== "score" ? t(`trending.heat.${kind}`, { n }) : n;
}

function PlatformCard({
  list,
  rows,
  locale,
  t,
}: {
  list: PlatformTrends;
  rows: TrendRow[];
  locale: Locale;
  t: Translate;
}) {
  const platform = PLATFORMS[list.platform];
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="flex min-w-0 items-center gap-2.5 text-lg font-semibold">
          <span
            aria-hidden
            className="size-2.5 shrink-0 rounded-full ring-1 ring-white/15"
            style={{ backgroundColor: platform.color }}
          />
          {platform.name[locale]}
        </h2>
        <a
          href={platform.home}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs text-white/55 hover:text-court-300"
        >
          {t("trending.open")}
          <ArrowUpRight className="size-3.5" />
        </a>
      </div>
      {list.fetchedAt && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-white/45">
          <span>
            {platform.nbaBoard
              ? t(list.platform === "reddit" ? "trending.hot" : "trending.board")
              : t("trending.nbaOf", { n: rows.length, total: list.total })}
          </span>
          <FreshnessStamp at={list.fetchedAt} cadence="minutes" />
        </div>
      )}
      {!list.fetchedAt ? (
        <Quiet icon={<Unplug />} title={t("trending.unavailable")} body={t("trending.unavailableBody")} />
      ) : rows.length === 0 ? (
        <Quiet icon={<CircleSlash />} title={t("trending.none")} body={t("trending.noneBody", { total: list.total })} />
      ) : (
        <ShowMore
          rest={rows.length > FIRST_ROWS ? <TrendRows rows={rows.slice(FIRST_ROWS)} /> : undefined}
          more={t("common.showAllCount", { n: rows.length })}
          less={t("common.showLess")}
          gap="gap-0"
          className="[&>button]:mt-3"
        >
          <TrendRows rows={rows.slice(0, FIRST_ROWS)} />
        </ShowMore>
      )}
    </Card>
  );
}

/** A list with nothing to show: one quiet line, so it doesn't take the room of a full one. */
function Quiet({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <div className="flex items-start gap-3 border-t border-white/[0.06] pt-3 text-sm">
      <span className="mt-0.5 text-white/35 [&_svg]:size-4">{icon}</span>
      <p>
        <span className="text-white/70">{title}</span> <span className="text-white/40">{body}</span>
      </p>
    </div>
  );
}

/** The platforms not on the page, and why. `reddit`: its list is on the page. */
function Missing({ t, reddit }: { t: Translate; reddit: boolean }) {
  const keys = (["weibo", "reddit", "x", "others"] as const).filter((k) => !(reddit && k === "reddit"));
  const lines = keys.map((k) => t(`trending.missing.${k}`));
  return (
    <Card>
      <h2 className="mb-3 flex items-center gap-2.5 text-lg font-semibold">
        <Flame className="size-4 text-white/40" />
        {t("trending.missing.title")}
      </h2>
      <ul className="grid gap-2 text-sm text-white/60">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Card>
  );
}
