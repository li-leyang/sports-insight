import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { formatYears, type Honor, type HonorKey } from "../honors";

/** The headline honors get the gold treatment. */
const MAJOR = new Set<HonorKey>(["mvp", "finalsMvp", "champion"]);

/** Honors, most important first: name, how many times, and the years. */
export function HonorsList({ honors, t }: { honors: Honor[]; t: Translate }) {
  return (
    <ul aria-label={t("player.awards")} className="divide-y divide-white/[0.06]">
      {honors.map((h) => {
        const major = h.key !== undefined && MAJOR.has(h.key);
        return (
          <li
            key={h.key ?? h.name}
            className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 first:pt-0 last:pb-0"
          >
            <span className={cn("font-medium", major && "text-gold-400")}>{h.key ? t(`honors.${h.key}`) : h.name}</span>
            {h.years.length > 1 && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-bold tabular-nums",
                  major ? "bg-gold-400/15 text-gold-400" : "bg-white/[0.08] text-white/70",
                )}
              >
                {t("honors.times", { count: h.years.length })}
              </span>
            )}
            <span className="ml-auto text-sm text-white/55 tabular-nums">{formatYears(h.years)}</span>
          </li>
        );
      })}
    </ul>
  );
}
