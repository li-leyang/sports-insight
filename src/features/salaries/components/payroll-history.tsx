import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { formatMoney, seasonLabel } from "@/lib/format";
import { type CapLevels, capPosition, type TeamPayroll } from "../model";
import { CapBadge } from "./cap-position";

/**
 * A team's payroll in each season the Salaries page offers, with the same numbers: the seasons ahead (the
 * contracts signed for them), then this one and the ones before, each with a bar against its highest, its
 * league rank and, where the season's cap lines are known, its cap position.
 */
export function PayrollHistory({
  team,
  seasons,
  now,
  levels,
  locale,
  t,
}: {
  team: string;
  seasons: { end: number; payroll: TeamPayroll }[];
  /** The current season, by the year it ends. */
  now: number;
  /** A season's cap lines, when known. */
  levels: (end: number) => CapLevels | undefined;
  locale: Locale;
  t: Translate;
}) {
  const max = Math.max(...seasons.map((s) => s.payroll.payroll), 1);
  const groups = [
    { label: t("salaries.laterSeasons"), seasons: seasons.filter((s) => s.end > now) },
    { label: t("salaries.pastSeasons"), seasons: seasons.filter((s) => s.end <= now) },
  ].filter((g) => g.seasons.length);
  return (
    <div className="grid gap-4">
      {groups.map((g) => (
        <section key={g.label} aria-label={g.label} className="grid gap-2">
          {groups.length > 1 && <h3 className="text-xs font-medium text-white/45">{g.label}</h3>}
          <ul className="grid gap-2">
            {g.seasons.map(({ end, payroll }) => {
              const lines = end >= now ? levels(end) : undefined;
              return (
                <li
                  key={end}
                  className="grid grid-cols-[4.5rem_1fr_6rem_3rem] items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[4.5rem_1fr_6rem_3rem_9.5rem]"
                >
                  <Link
                    href={localePath(locale, `/salaries?season=${end}&view=players&team=${team}`)}
                    className="text-white/55 tabular hover:text-court-300"
                  >
                    {seasonLabel(end)}
                  </Link>
                  <span className="h-2.5 overflow-hidden rounded-full bg-white/5">
                    <span
                      className={
                        end > now
                          ? "block h-full rounded-full bg-court-400/45"
                          : "block h-full rounded-full bg-gradient-to-r from-court-500 to-sun"
                      }
                      style={{ width: `${Math.max(4, (payroll.payroll / max) * 100)}%` }}
                    />
                  </span>
                  <span className="text-right font-medium tabular">{formatMoney(payroll.payroll, locale)}</span>
                  <span className="text-right text-xs text-white/45 tabular">
                    {t("player.rankShort", { rank: payroll.rank })}
                  </span>
                  <span className="col-start-2 col-end-5 sm:col-auto">
                    {lines && <CapBadge over={capPosition(payroll.payroll, lines).over} t={t} />}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <p className="text-xs text-white/45">{t("salaries.payrollNote")}</p>
      <Link
        href={localePath(locale, `/salaries?view=players&team=${team}`)}
        className="flex w-fit items-center gap-0.5 text-sm font-medium text-court-300 hover:text-court-400"
      >
        {t("salaries.all")}
        <ChevronRight className="size-4" />
      </Link>
    </div>
  );
}
