import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { formatMoney, seasonLabel } from "@/lib/format";
import type { TeamPayroll } from "../model";

/** A team's payroll in each season covered, with a bar against its highest and its league rank. */
export function PayrollHistory({
  team,
  seasons,
  locale,
  t,
}: {
  team: string;
  seasons: { end: number; payroll: TeamPayroll }[];
  locale: Locale;
  t: Translate;
}) {
  const max = Math.max(...seasons.map((s) => s.payroll.payroll), 1);
  return (
    <div className="grid gap-4">
      <ul className="grid gap-2">
        {seasons.map(({ end, payroll }) => (
          <li key={end} className="grid grid-cols-[4.5rem_1fr_6rem_3rem] items-center gap-3 text-sm">
            <Link
              href={localePath(locale, `/salaries?season=${end}&view=players&team=${team}`)}
              className="text-white/55 tabular hover:text-court-300"
            >
              {seasonLabel(end)}
            </Link>
            <span className="h-2.5 overflow-hidden rounded-full bg-white/5">
              <span
                className="block h-full rounded-full bg-gradient-to-r from-court-500 to-gold-400"
                style={{ width: `${Math.max(4, (payroll.payroll / max) * 100)}%` }}
              />
            </span>
            <span className="text-right font-medium tabular">{formatMoney(payroll.payroll, locale)}</span>
            <span className="text-right text-xs text-white/45 tabular">
              {t("player.rankShort", { rank: payroll.rank })}
            </span>
          </li>
        ))}
      </ul>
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
