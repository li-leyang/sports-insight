import { DatabaseZap, PlugZap } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { searchNicknames } from "@/features/nicknames";
import {
  ArchiveList,
  ArchiveSkeleton,
  type ArchiveGroup,
  type ArchiveSide,
} from "@/features/prep/components/archive-list";
import { PrepTabHeader } from "@/features/prep/components/prep-tab-header";
import { getArchive, type ArchiveRow } from "@/features/prep/library";
import { bestPrep, groupByMonth, searchText } from "@/features/prep/tab-model";
import { intlLocale, type Locale } from "@/i18n/config";
import { teamExtra, teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import type { Translate } from "@/i18n/translator";
import type { GameSide } from "@/lib/nba/types";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("prepTab.archive")} · ${t("prepTab.title")}` };
}

/** Her preps for games that are over, kept for good: newest first by month, with the final score, by team. */
export default async function PrepArchivePage() {
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  return (
    <div>
      <PrepTabHeader view="archive" locale={locale} t={t} />
      <Suspense fallback={<ArchiveSkeleton />}>
        <ArchiveContent />
      </Suspense>
    </div>
  );
}

/** Every name a team goes by, in both languages, for the search. */
function teamKeys(team: GameSide["team"]): string[] {
  const extra = teamExtra(team.id);
  return [team.name, team.shortName, team.abbreviation, extra?.zh, extra?.zhShort, ...searchNicknames("team", team.id)]
    .filter((k): k is string => Boolean(k))
    .map(searchText);
}

function side(s: GameSide, locale: Locale): ArchiveSide {
  return { name: teamName(s.team, locale), logo: s.team.logo, score: s.score, winner: s.winner };
}

function groups(rows: ArchiveRow[], timeZone: string, locale: Locale, t: Translate): ArchiveGroup[] {
  const tag = intlLocale[locale];
  const monthLabel = new Intl.DateTimeFormat(tag, { year: "numeric", month: "long", timeZone });
  const day = new Intl.DateTimeFormat(tag, { day: "numeric", timeZone });
  const weekday = new Intl.DateTimeFormat(tag, { weekday: "short", timeZone });
  return groupByMonth(rows, timeZone).map((group) => ({
    label: monthLabel.format(new Date(group.items[0].date)),
    items: group.items.map((row) => {
      const at = new Date(row.date);
      const open = bestPrep(row.preps) ?? row.preps[0];
      const game = row.game;
      const overtime = game && game.period && game.period > 4 ? game.period - 4 : 0;
      return {
        gameId: row.gameId,
        href: localePath(locale, `/prep/archive/${open.id}`),
        // "28" reads as a day; Chinese adds 日 to the number on its own.
        day: day.format(at).replace(/日$/, ""),
        weekday: weekday.format(at),
        sides: game ? [side(game.away, locale), side(game.home, locale)] : undefined,
        title: game ? undefined : t("prepTab.unknownGame", { id: row.gameId }),
        result: overtime
          ? `${t("today.final")}/${overtime > 1 ? `${overtime}OT` : "OT"}`
          : game
            ? t("today.final")
            : "",
        prepCount: row.preps.length,
        keys: game ? [...teamKeys(game.away.team), ...teamKeys(game.home.team)].join(" | ") : searchText(row.gameId),
      };
    }),
  }));
}

async function ArchiveContent() {
  const [rows, timeZone, locale, t] = await Promise.all([getArchive(), getTimeZone(), getLocale(), getT()]);
  if (rows === undefined) {
    return (
      <Card>
        <EmptyState icon={<PlugZap />} title={t("auth.notConfigured")} body={t("auth.notConfiguredBody")} />
      </Card>
    );
  }
  if (rows === "not_set_up") {
    return (
      <Card>
        <EmptyState icon={<DatabaseZap />} title={t("prep.notSetUp")} body={t("prep.notSetUpBody")} />
      </Card>
    );
  }
  return <ArchiveList groups={groups(rows, timeZone, locale, t)} />;
}
