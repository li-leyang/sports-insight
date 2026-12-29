import { ArrowLeftRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Card, CardHeader } from "@/components/ui/card";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { dayIn } from "@/features/calendar/model";
import { getLocale, getT } from "@/i18n/server";
import { localePath } from "@/i18n/paths";
import { getTeams } from "@/lib/espn/client";
import { getTimeZone } from "@/lib/time-zone";
import { latestTransactions, recentTransactions, transactionItems, yearOf } from "../api";
import { TransactionList } from "./transaction-list";

/** Entries shown before "show all" when the card lists a stretch of days. */
const SHOWN = 6;

/**
 * Transactions, league-wide or for one team, with a link to the whole feed: the newest `count`, or with
 * `days`, everything from the last that many days (the first few shown, the rest behind "show all").
 */
export async function TransactionsCard({
  team,
  count = 6,
  days,
  title: heading,
  shown: firstShown = SHOWN,
}: {
  team?: string;
  count?: number;
  days?: number;
  /** Instead of "Last 14 days" or "Latest moves". */
  title?: string;
  /** Entries shown before "show all", for a stretch of days. */
  shown?: number;
}) {
  await connection(); // "latest" depends on the current date
  const [tz, teams, locale, t] = await Promise.all([getTimeZone(), getTeams(), getLocale(), getT()]);
  const now = new Date();
  const today = dayIn(now.toISOString(), tz);
  const since = days ? dayIn(new Date(now.getTime() - (days - 1) * 86_400_000).toISOString(), tz) : undefined;
  const entries = since ? await recentTransactions(today, since, team) : await latestTransactions(today, count, team);
  const [items, read] = await Promise.all([
    transactionItems(entries, locale),
    yearOf(Number(today.slice(0, 4)), today),
  ]);
  const year = today.slice(0, 4);
  // When ESPN's list for this year was read (a cache hit: the entries above came from the same read).
  const stamp = (className?: string) =>
    read.fetchedAt && (
      <FreshnessStamp
        at={read.fetchedAt}
        cadence={read.cadence}
        failed={read.failed}
        source={t("sources.espn")}
        className={className}
      />
    );
  const title =
    heading ??
    (since ? t("transactions.recent", { n: days! }) : t(team ? "transactions.teamTitle" : "transactions.latest"));
  return (
    <Card role="region" aria-label={title}>
      <CardHeader
        title={title}
        icon={<ArrowLeftRight className="size-4" />}
        action={
          <div className="flex items-center gap-3">
            {stamp("max-sm:hidden")}
            <Link
              href={localePath(locale, `/transactions?year=${year}${team ? `&team=${team}` : ""}`)}
              className="flex items-center gap-0.5 text-sm font-medium text-court-300 hover:text-court-400"
            >
              {t("transactions.all")}
              <ChevronRight className="size-4" />
            </Link>
          </div>
        }
      />
      {items.length ? (
        (() => {
          const list = (part: typeof items) => (
            <TransactionList
              items={part}
              teams={new Map(teams.map((x) => [x.id, x]))}
              team={team}
              // Early in January the newest can be last year's.
              withYear={items.some((i) => !i.date.startsWith(year))}
              locale={locale}
              t={t}
            />
          );
          if (!since || items.length <= firstShown) return list(items);
          // The rest behind a toggle that works without JavaScript; a day split across the two keeps one heading.
          const cut = items.findIndex((item, i) => i >= firstShown && item.date !== items[firstShown - 1].date);
          if (cut === -1) return list(items);
          return (
            <div className="group grid gap-5">
              {list(items.slice(0, cut))}
              <div className="hidden group-has-[:checked]:block">{list(items.slice(cut))}</div>
              <label className="flex h-10 cursor-pointer items-center justify-center rounded-full bg-white/[0.06] text-sm font-semibold text-white/70 select-none group-has-[:checked]:hidden hover:bg-white/10 hover:text-white">
                <input type="checkbox" className="sr-only" />
                {t("transactions.showAll", { n: items.length })}
              </label>
            </div>
          );
        })()
      ) : (
        <p className="py-6 text-center text-white/45">
          {t(since ? "transactions.noneRecent" : "transactions.none", { n: days ?? 0 })}
        </p>
      )}
      {/* On phones the header has no room for it: under the list, as the brief's sections have it. */}
      {stamp("mt-4 sm:hidden")}
    </Card>
  );
}
