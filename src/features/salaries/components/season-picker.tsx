"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Select } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";

/** The season to show, by the year it ends; each choice is a new address, keeping the view and team. */
export function SeasonPicker({ seasons, value }: { seasons: { end: number; label: string }[]; value: number }) {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  return (
    <label className={cn("flex items-center gap-2 text-sm text-white/55", pending && "opacity-60")}>
      {t("salaries.season")}
      <Select
        value={value}
        className="w-36"
        onChange={(e) => {
          const next = new URLSearchParams(params.toString());
          next.set("season", e.target.value);
          next.delete("page");
          startTransition(() => router.push(`?${next}`, { scroll: false }));
        }}
      >
        {seasons.map((s) => (
          <option key={s.end} value={s.end}>
            {s.label}
          </option>
        ))}
      </Select>
    </label>
  );
}
