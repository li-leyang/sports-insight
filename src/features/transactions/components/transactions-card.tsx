import { ArrowLeftRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Card, CardHeader } from "@/components/ui/card";
import { dayIn } from "@/features/calendar/model";
import { getLocale, getT } from "@/i18n/server";
import { localePath } from "@/i18n/paths";
import { getTeams } from "@/lib/espn/client";
import { getTimeZone } from "@/lib/time-zone";
import { latestTransactions, transactionItems } from "../api";
import { TransactionList } from "./transaction-list";

/** The newest few transactions, league-wide or for one team, with a link to the whole feed. */
export async function TransactionsCard({ team, count = 6 }: { team?: string; count?: number }) {
  await connection(); // "latest" depends on the current date
  const [tz, teams, locale, t] = await Promise.all([getTimeZone(), getTeams(), getLocale(), getT()]);
  const today = dayIn(new Date().toISOString(), tz);
  const items = await transactionItems(await latestTransactions(today, count, team), locale);
  const year = today.slice(0, 4);
  const title = t(team ? "transactions.teamTitle" : "transactions.latest");
  return (
    <Card role="region" aria-label={title}>
      <CardHeader
        title={title}
        icon={<ArrowLeftRight className="size-4" />}
        action={
          <Link
            href={localePath(locale, `/transactions?year=${year}${team ? `&team=${team}` : ""}`)}
            className="flex items-center gap-0.5 text-sm font-medium text-court-300 hover:text-court-400"
          >
            {t("transactions.all")}
            <ChevronRight className="size-4" />
          </Link>
        }
      />
      {items.length ? (
        <TransactionList
          items={items}
          teams={new Map(teams.map((x) => [x.id, x]))}
          team={team}
          // Early in January the newest can be last year's.
          withYear={items.some((i) => !i.date.startsWith(year))}
          locale={locale}
          t={t}
        />
      ) : (
        <p className="py-6 text-center text-white/45">{t("transactions.none")}</p>
      )}
    </Card>
  );
}
