import { DatabaseZap, PlugZap } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { searchNicknames } from "@/features/nicknames";
import { PostgameTabHeader } from "@/features/postgame/components/postgame-tab";
import { getPostgameTab, type PostgameTabItem } from "@/features/postgame/tab";
import {
  ArchiveList,
  ArchiveSkeleton,
  type ArchiveGroup,
  type ArchiveSide,
} from "@/features/prep/components/archive-list";
import { groupByMonth, searchText } from "@/features/prep/tab-model";
import { intlLocale, type Locale } from "@/i18n/config";
import { teamExtra, teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import type { Translate } from "@/i18n/translator";
import type { GameSide } from "@/lib/nba/types";
import { getTimeZone } from "@/lib/time-zone";
import { dateTimeFormat } from "@/lib/intl";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("postgameTab.archive")} · ${t("postgameTab.title")}` };
}

/** Her finished interviews, newest first by month, with the final score, by team: each opens read-only. */
export default async function PostgameArchivePage() {
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  return (
    <div>
      <PostgameTabHeader view="archive" locale={locale} t={t} />
      <Suspense fallback={<ArchiveSkeleton />}>
        <ArchiveContent />
      </Suspense>
    </div>
  );
}

function teamKeys(team: GameSide["team"]): string[] {
  const extra = teamExtra(team.id);
  return [team.name, team.shortName, team.abbreviation, extra?.zh, extra?.zhShort, ...searchNicknames("team", team.id)]
    .filter((k): k is string => Boolean(k))
    .map(searchText);
}

const side = (s: GameSide, locale: Locale): ArchiveSide => ({
  name: teamName(s.team, locale),
  logo: s.team.logo,
  score: s.score,
  winner: s.winner,
});

function groups(items: PostgameTabItem[], timeZone: string, locale: Locale, t: Translate): ArchiveGroup[] {
  const tag = intlLocale[locale];
  const monthLabel = dateTimeFormat(tag, { year: "numeric", month: "long", timeZone });
  const day = dateTimeFormat(tag, { day: "numeric", timeZone });
  const weekday = dateTimeFormat(tag, { weekday: "short", timeZone });
  const rows = items.map((item) => ({ ...item, date: item.game.date }));
  return groupByMonth(rows, timeZone).map((group) => ({
    label: monthLabel.format(new Date(group.items[0].date)),
    items: group.items.map(({ game, session }) => {
      const overtime = game.period && game.period > 4 ? game.period - 4 : 0;
      return {
        gameId: game.id,
        href: localePath(locale, `/games/${game.id}/postgame`),
        day: day.format(new Date(game.date)).replace(/日$/, ""),
        weekday: weekday.format(new Date(game.date)),
        sides: [side(game.away, locale), side(game.home, locale)],
        result: overtime ? `${t("today.final")}/${overtime > 1 ? `${overtime}OT` : "OT"}` : t("today.final"),
        detail: session?.doneBy === "auto" ? t("postgameTab.doneAuto") : t("postgameTab.doneUser"),
        keys: [...teamKeys(game.away.team), ...teamKeys(game.home.team)].join(" | "),
      };
    }),
  }));
}

async function ArchiveContent() {
  const [tab, timeZone, locale, t] = await Promise.all([getPostgameTab(), getTimeZone(), getLocale(), getT()]);
  if (tab === undefined) {
    return (
      <Card>
        <EmptyState icon={<PlugZap />} title={t("auth.notConfigured")} body={t("auth.notConfiguredBody")} />
      </Card>
    );
  }
  if (tab === "not_ready") {
    return (
      <Card>
        <EmptyState icon={<DatabaseZap />} title={t("postgame.notReadyTitle")} body={t("postgame.notReadyBody")} />
      </Card>
    );
  }
  return (
    <ArchiveList
      groups={groups(tab.done, timeZone, locale, t)}
      empty={{ title: t("postgameTab.archiveEmptyTitle"), body: t("postgameTab.archiveEmptyBody") }}
    />
  );
}
