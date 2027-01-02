import { Trophy } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { ShowMore } from "@/components/ui/show-more";
import { Skeleton } from "@/components/ui/skeleton";
import { TeamLogo } from "@/features/teams/components/team-logo";
import type { Locale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import type { Translate } from "@/i18n/translator";
import type { Game } from "@/lib/nba/types";
import type { GameMilestones } from "../api";
import { describeItem } from "../describe";
import { describeContext, orderedItems } from "../view";
import type { Item } from "../model";
import { type ChipTone, MilestoneRow } from "./milestone-row";

/** Rows a team shows before "Show all". */
const SHOWN = 4;

/** The chip and its tone for an item before the game: how likely it is. */
export function itemChip(item: Item, t: Translate): { chip: string; tone: ChipTone } {
  if (item.kind === "streak" && !item.reach) return { chip: t("milestones.chip.active"), tone: "plain" };
  return item.reach === "likely"
    ? { chip: t("milestones.chip.likely"), tone: "good" }
    : { chip: t("milestones.chip.possible"), tone: "plain" };
}

/**
 * Milestones and records within reach in a game, on the Prep tab: both teams' players, each team under its logo,
 * every line with what it is measured from and when ESPN was read. Says so when the game doesn't count in the
 * regular season's numbers, when nothing is within reach, and when some players couldn't be read.
 */
export function MilestonesCard({
  game,
  data,
  locale,
  t,
  timeZone,
}: {
  game: Game;
  data?: GameMilestones;
  locale: Locale;
  t: Translate;
  timeZone: string;
}) {
  const header = (
    <CardHeader
      title={t("milestones.title")}
      icon={<Trophy className="size-4" />}
      stamp={data?.fetchedAt && <FreshnessStamp at={data.fetchedAt} cadence="hours" source={t("sources.espn")} />}
    />
  );
  if (!data) {
    return (
      <Card id="milestones" role="region" aria-label={t("milestones.title")} className="scroll-mt-20">
        {header}
        <p className="text-sm text-white/55">{t("milestones.unavailable")}</p>
      </Card>
    );
  }
  if (data.notCounted) {
    return (
      <Card id="milestones" role="region" aria-label={t("milestones.title")} className="scroll-mt-20">
        {header}
        <p className="text-sm text-white/55">{t(`milestones.notCounted.${data.notCounted}`)}</p>
      </Card>
    );
  }
  const ctx = describeContext(data, locale, t, timeZone);
  const teams = [game.away.team, game.home.team];
  const groups = teams.map((team) => ({ team, rows: orderedItems(data, team.id) }));
  const any = groups.some((g) => g.rows.length > 0);
  return (
    <Card id="milestones" role="region" aria-label={t("milestones.title")} className="scroll-mt-20">
      {header}
      <p className="-mt-2 mb-4 text-xs leading-relaxed text-white/50">{t("milestones.rule")}</p>
      {!any && <p className="text-sm text-white/55">{t("milestones.empty")}</p>}
      {any && (
        <div className="grid gap-5 lg:grid-cols-2 lg:gap-6">
          {groups.map(({ team, rows }) => {
            const row = ({ item, player, basis }: (typeof rows)[number], i: number) => {
              const chip = itemChip(item, t);
              return (
                <MilestoneRow
                  key={i}
                  described={describeItem(item, basis.baseline, basis.fetchedAt, ctx, player.injury)}
                  headshot={player.headshot}
                  {...chip}
                />
              );
            };
            return (
              <section key={team.id} aria-label={teamName(team, locale, true)} className="grid content-start gap-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white/75">
                  <span className="grid size-7 place-items-center rounded-lg bg-snow/90 p-0.5">
                    <TeamLogo src={team.logo} name={team.name} size={22} />
                  </span>
                  {teamName(team, locale, true)}
                </h3>
                {rows.length === 0 ? (
                  <p className="text-sm text-white/45">{t("milestones.todayNone")}</p>
                ) : (
                  <ShowMore
                    gap="gap-3"
                    more={t("common.showAllCount", { n: rows.length })}
                    less={t("common.showLess")}
                    rest={
                      rows.length > SHOWN && (
                        <ul className="divide-y divide-white/5 border-t border-white/5 pt-3">
                          {rows.slice(SHOWN).map((r, i) => row(r, i + SHOWN))}
                        </ul>
                      )
                    }
                  >
                    <ul className="divide-y divide-white/5">{rows.slice(0, SHOWN).map(row)}</ul>
                  </ShowMore>
                )}
              </section>
            );
          })}
        </div>
      )}
      {data.unread > 0 && <p className="mt-4 text-xs text-white/45">{t("milestones.unread", { n: data.unread })}</p>}
      {data.boards.snapshotFailed && <p className="mt-2 text-xs text-amber-300">{t("milestones.basis.boardsLate")}</p>}
    </Card>
  );
}

/** The card while the numbers are read: the same header, and rows where they will be. */
export function MilestonesCardSkeleton({ t }: { t: Translate }) {
  return (
    <Card id="milestones" role="region" aria-label={t("milestones.title")} className="scroll-mt-20">
      <CardHeader title={t("milestones.title")} icon={<Trophy className="size-4" />} />
      <Skeleton className="-mt-2 mb-4 h-8" />
      <div className="grid gap-5 lg:grid-cols-2 lg:gap-6">
        {[0, 1].map((i) => (
          <div key={i} className="grid content-start gap-3">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        ))}
      </div>
    </Card>
  );
}
