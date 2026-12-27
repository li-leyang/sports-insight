"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Select } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { KINDS, type Kind } from "../parse";
import { KIND_STYLES } from "./kind-styles";

export interface FilterValues {
  year: number;
  /** 0 for every month. */
  month: number;
  /** "" for every team. */
  team: string;
  /** Kinds of move to show; none for every kind. */
  kinds: Kind[];
}

/**
 * Year, month, team and kinds of move for the transactions feed. Each choice is a new URL (the page filters on the server),
 * starting again from the first page.
 */
export function TransactionFilters({
  values,
  years,
  teams,
  months,
  counts,
}: {
  values: FilterValues;
  /** Newest first. */
  years: number[];
  /** Sorted by how they read in the current language. */
  teams: { id: string; label: string }[];
  /** "January" ... "December", or "1月" ... "12月". */
  months: string[];
  /** Notes of each kind for the year, month and team chosen. */
  counts: Record<Kind, number>;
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
    if (next.kinds.length) params.set("kind", next.kinds.join(","));
    startTransition(() => router.push(`?${params}`, { scroll: false }));
  };

  const field = "grid gap-1.5 text-xs font-medium text-white/55";
  // Chosen tags in their own colors; the rest quiet until hovered.
  const chip = (on: boolean, colors: string) =>
    cn(
      "rounded-full px-3 py-1.5 text-sm font-semibold transition",
      on ? colors : "bg-white/[0.06] text-white/60 hover:text-white",
      on && "ring-1 ring-current/40",
    );
  return (
    <form
      aria-label={t("transactions.filters")}
      aria-busy={pending}
      className={cn("grid gap-3 transition", pending && "opacity-60")}
      onSubmit={(e) => e.preventDefault()}
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[8rem_9rem_minmax(0,16rem)]">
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
      </div>
      <div role="group" aria-label={t("transactions.kind")} className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={!values.kinds.length}
          onClick={() => go({ kinds: [] })}
          className={chip(!values.kinds.length, "bg-white text-ink-950")}
        >
          {t("transactions.allKinds")}
        </button>
        {KINDS.filter((k) => counts[k] || values.kinds.includes(k)).map((k) => {
          const on = values.kinds.includes(k);
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              onClick={() => go({ kinds: on ? values.kinds.filter((x) => x !== k) : [...values.kinds, k] })}
              className={chip(on, KIND_STYLES[k])}
            >
              {t(`transactions.kinds.${k}`)} <span className="ml-0.5 tabular-nums opacity-60">{counts[k]}</span>
            </button>
          );
        })}
      </div>
    </form>
  );
}
