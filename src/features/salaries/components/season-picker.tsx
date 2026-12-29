"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Select } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";

/**
 * The season to show, by the year it ends, in groups (the seasons ahead, then this one and the ones before);
 * each choice is a new address, keeping the view and team.
 */
export function SeasonPicker({
  groups,
  value,
}: {
  groups: { label: string; seasons: { end: number; label: string }[] }[];
  value: number;
}) {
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
        {groups
          .filter((g) => g.seasons.length)
          .map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.seasons.map((s) => (
                <option key={s.end} value={s.end}>
                  {s.label}
                </option>
              ))}
            </optgroup>
          ))}
      </Select>
    </label>
  );
}
