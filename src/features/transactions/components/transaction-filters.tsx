"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Select } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";

export interface FilterValues {
  year: number;
  /** 0 for every month. */
  month: number;
  /** "" for every team. */
  team: string;
}

/**
 * Year, month and team for the transactions feed. Each choice is a new URL (the page filters on the server),
 * starting again from the first page.
 */
export function TransactionFilters({
  values,
  years,
  teams,
  months,
}: {
  values: FilterValues;
  /** Newest first. */
  years: number[];
  /** Sorted by how they read in the current language. */
  teams: { id: string; label: string }[];
  /** "January" ... "December", or "1月" ... "12月". */
  months: string[];
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const go = (change: Partial<FilterValues>) => {
    const next = { ...values, ...change };
    const params = new URLSearchParams();
    params.set("year", String(next.year));
    if (next.month) params.set("month", String(next.month));
    if (next.team) params.set("team", next.team);
    startTransition(() => router.push(`?${params}`, { scroll: false }));
  };

  const field = "grid gap-1.5 text-xs font-medium text-white/55";
  return (
    <form
      aria-label={t("transactions.filters")}
      aria-busy={pending}
      className={cn(
        "grid grid-cols-2 gap-3 transition sm:grid-cols-[8rem_9rem_minmax(0,16rem)]",
        pending && "opacity-60",
      )}
      onSubmit={(e) => e.preventDefault()}
    >
      <label className={field}>
        {t("transactions.year")}
        <Select value={values.year} onChange={(e) => go({ year: Number(e.target.value) })}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </Select>
      </label>
      <label className={field}>
        {t("transactions.month")}
        <Select value={values.month} onChange={(e) => go({ month: Number(e.target.value) })}>
          <option value={0}>{t("transactions.allMonths")}</option>
          {months.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </Select>
      </label>
      <label className={cn(field, "col-span-2 sm:col-span-1")}>
        {t("transactions.team")}
        <Select value={values.team} onChange={(e) => go({ team: e.target.value })}>
          <option value="">{t("transactions.allTeams")}</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.label}
            </option>
          ))}
        </Select>
      </label>
    </form>
  );
}
