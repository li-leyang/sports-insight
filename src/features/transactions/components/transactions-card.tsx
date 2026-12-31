import { ArrowLeftRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Card, CardHeader } from "@/components/ui/card";
import { FoldBody, FoldButton, FoldProvider, FoldSummary } from "@/components/ui/fold";
import { ShowMore } from "@/components/ui/show-more";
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
  id,
  folded,
  className,
}: {
  team?: string;
  count?: number;
  days?: number;
  /** Instead of "Last 14 days" or "Latest moves". */
  title?: string;
  /** Entries shown before "show all", for a stretch of days. */
  shown?: number;
  /** For a link to the card (the News page's contents). */
  id?: string;
  /** Foldable (Today), and whether she left it folded (src/lib/folded.ts). */
  folded?: boolean;
  className?: string;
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
  // Folded (Today), it folds away with the body, so a folded card is one height.
  const stamp = read.fetchedAt && (
    <FoldBody secondary>
      <FreshnessStamp at={read.fetchedAt} cadence={read.cadence} failed={read.failed} source={t("sources.espn")} />
    </FoldBody>
  );
  const title =
    heading ??
    (since ? t("transactions.recent", { n: days! }) : t(team ? "transactions.teamTitle" : "transactions.latest"));
  const card = (
    <Card id={id} role="region" aria-label={title} className={className}>
      <CardHeader
        title={title}
        icon={<ArrowLeftRight className="size-4" />}
        stamp={stamp}
        action={
          // No gap, as in Section: the chevron's own target spaces it from the link.
          <div className="flex items-center">
            <Link
              href={localePath(locale, `/transactions?year=${year}${team ? `&team=${team}` : ""}`)}
              className="flex items-center gap-0.5 text-sm font-medium whitespace-nowrap text-court-300 hover:text-court-400"
            >
              {t("transactions.all")}
              <ChevronRight className="size-4" />
            </Link>
            <FoldButton />
          </div>
        }
      />
      <FoldSummary>
        {items.length
          ? t("fold.moves", { n: items.length })
          : t(since ? "transactions.noneRecent" : "transactions.none", { n: days ?? 0 })}
      </FoldSummary>
      <FoldBody>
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
            // The rest behind "show all"; a day split across the two keeps one heading.
            const cut = items.findIndex((item, i) => i >= firstShown && item.date !== items[firstShown - 1].date);
            if (cut === -1) return list(items);
            return (
              <ShowMore
                rest={list(items.slice(cut))}
                more={t("common.showAllCount", { n: items.length })}
                less={t("common.showLess")}
                gap="gap-5"
              >
                {list(items.slice(0, cut))}
              </ShowMore>
            );
          })()
        ) : (
          <p className="py-6 text-center text-white/45">
            {t(since ? "transactions.noneRecent" : "transactions.none", { n: days ?? 0 })}
          </p>
        )}
      </FoldBody>
    </Card>
  );
  return folded === undefined ? (
    card
  ) : (
    <FoldProvider id={id ?? "moves"} folded={folded} title={title}>
      {card}
    </FoldProvider>
  );
}
