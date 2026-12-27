import { ChevronLeft, ChevronRight, Repeat } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { dayIn } from "@/features/calendar/model";
import { pageLinks, pageOf } from "@/features/stats/table";
import { FIRST_YEAR, findTransactions, kindCounts, transactionItems } from "@/features/transactions/api";
import { isKind, kindsOf } from "@/features/transactions/parse";
import { TransactionFilters, type FilterValues } from "@/features/transactions/components/transaction-filters";
import { TransactionList } from "@/features/transactions/components/transaction-list";
import { intlLocale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import { getLocale, getT } from "@/i18n/server";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { getTeams } from "@/lib/espn/client";
import { getTimeZone } from "@/lib/time-zone";

/** A page of the feed: enough to scan a busy day (trade deadline) without a very long page. */
const PAGE_SIZE = 25;

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("transactions.title") };
}

export default async function TransactionsPage({ searchParams }: PageProps<"/[locale]/transactions">) {
  const t = await getT();
  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title={t("transactions.title")} subtitle={t("transactions.subtitle")} />
      <Suspense fallback={<Skeleton className="h-[640px] rounded-[var(--radius-card)]" />}>
        <Feed searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function Feed({ searchParams }: Pick<PageProps<"/[locale]/transactions">, "searchParams">) {
  const [params, tz, teams, locale, t] = await Promise.all([
    searchParams,
    getTimeZone(),
    getTeams(),
    getLocale(),
    getT(),
  ]);
  const today = dayIn(new Date().toISOString(), tz);
  const thisYear = Number(today.slice(0, 4));
  const years = Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => thisYear - i);

  const year = Number(one(params.year));
  const month = Number(one(params.month));
  const team = one(params.team);
  const values: FilterValues = {
    year: years.includes(year) ? year : thisYear,
    month: Number.isInteger(month) && month >= 1 && month <= 12 ? month : 0,
    team: teams.some((x) => x.id === team) ? team! : "",
    kinds: [...new Set((one(params.kind) ?? "").split(",").filter(isKind))],
  };

  // The tags count every note for the year, month and team, so each says how many choosing it would show.
  const inScope = await findTransactions(
    { year: values.year, month: values.month || undefined, team: values.team || undefined },
    today,
  );
  const found = values.kinds.length
    ? inScope.filter((x) => kindsOf(x.note).some((k) => values.kinds.includes(k)))
    : inScope;
  const shown = pageOf(found, PAGE_SIZE, Number(one(params.page)) || 1);
  const items = await transactionItems(shown.rows, locale);

  const monthNames = Array.from({ length: 12 }, (_, i) =>
    new Intl.DateTimeFormat(intlLocale[locale], { month: "long", timeZone: "UTC" }).format(Date.UTC(2000, i, 1)),
  );
  const teamOptions = teams
    .map((x) => ({ id: x.id, label: teamName(x, locale) }))
    .sort((a, b) => a.label.localeCompare(b.label, intlLocale[locale]));

  const href = (page: number) => {
    const q = new URLSearchParams({ year: String(values.year) });
    if (values.month) q.set("month", String(values.month));
    if (values.team) q.set("team", values.team);
    if (values.kinds.length) q.set("kind", values.kinds.join(","));
    if (page > 1) q.set("page", String(page));
    return `?${q}`;
  };

  return (
    <div className="grid grid-cols-1 gap-5">
      <TransactionFilters
        values={values}
        years={years}
        teams={teamOptions}
        months={monthNames}
        counts={kindCounts(inScope)}
      />
      <Card>
        {items.length ? (
          <div className="grid gap-5">
            <p className="text-xs text-white/45 tabular-nums">
              {t("transactions.range", {
                first: shown.start + 1,
                last: shown.start + items.length,
                total: found.length,
              })}
            </p>
            <TransactionList
              items={items}
              teams={new Map(teams.map((x) => [x.id, x]))}
              team={values.team || undefined}
              locale={locale}
              t={t}
            />
            {shown.pages > 1 && <Pager page={shown.page} pages={shown.pages} href={href} t={t} />}
          </div>
        ) : (
          <EmptyState icon={<Repeat />} title={t("transactions.none")} body={t("transactions.noneBody")} />
        )}
      </Card>
    </div>
  );
}

function Pager({
  page,
  pages,
  href,
  t,
}: {
  page: number;
  pages: number;
  href: (page: number) => string;
  t: Translate;
}) {
  const button = (on: boolean, disabled = false) =>
    cn(
      "grid h-8 min-w-8 place-items-center rounded-full px-2 text-sm font-medium tabular-nums transition",
      on ? "bg-white text-ink-950" : "text-white/65 hover:bg-white/10 hover:text-white",
      disabled && "pointer-events-none opacity-30",
    );
  return (
    <nav aria-label={t("statsView.pages")} className="flex items-center justify-center gap-0.5">
      <Link
        href={href(page - 1)}
        className={button(false, page === 1)}
        aria-disabled={page === 1}
        tabIndex={page === 1 ? -1 : undefined}
        aria-label={t("statsView.previousPage")}
      >
        <ChevronLeft className="size-4" />
      </Link>
      {pageLinks(page, pages).map((n, i) =>
        n === "gap" ? (
          <span key={`gap-${i}`} aria-hidden className="w-6 text-center text-white/35">
            …
          </span>
        ) : (
          <Link
            key={n}
            href={href(n)}
            className={button(n === page)}
            aria-current={n === page ? "page" : undefined}
            aria-label={t("statsView.pageN", { n })}
          >
            {n}
          </Link>
        ),
      )}
      <Link
        href={href(page + 1)}
        className={button(false, page === pages)}
        aria-disabled={page === pages}
        tabIndex={page === pages ? -1 : undefined}
        aria-label={t("statsView.nextPage")}
      >
        <ChevronRight className="size-4" />
      </Link>
    </nav>
  );
}
