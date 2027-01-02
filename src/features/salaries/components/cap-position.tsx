/**
 * The salary cap's lines and where a payroll sits against them: a badge per team, the marks on the payroll
 * bars, and the key above the table that names the marks with the season's amounts.
 */
import type { Locale } from "@/i18n/config";
import type { Translate } from "@/i18n/translator";
import { formatMoney } from "@/lib/format";
import type { CapLevels, CapLine, CapPosition } from "../model";
import { numberFormat } from "@/lib/intl";

/** The lines marked on the payroll bars (the minimum sits under every payroll, so it isn't). */
export const TICKED_LINES = ["cap", "tax", "firstApron", "secondApron"] as const satisfies CapLine[];

/** Each line's mark, from a neutral cap up to a red second apron, the order the penalties grow in. */
export const LINE_TICK: Record<(typeof TICKED_LINES)[number], string> = {
  cap: "bg-white/60",
  tax: "bg-gold-400",
  firstApron: "bg-court-400",
  secondApron: "bg-rose-400",
};

/** A badge's colors by the highest line passed; undefined is under the minimum team salary. */
const BADGE: Record<CapLine | "none", string> = {
  none: "bg-sky-400/10 text-sky-400",
  minimum: "bg-mint-400/10 text-mint-400",
  cap: "bg-white/[0.07] text-white/75",
  tax: "bg-gold-400/10 text-gold-400",
  firstApron: "bg-court-400/10 text-court-400",
  secondApron: "bg-rose-400/10 text-rose-400",
};

/** Where a payroll sits, in words: "Under the cap", "Over the tax", "Over the second apron". */
export function CapBadge({ over, t }: { over?: CapLine; t: Translate }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${BADGE[over ?? "none"]}`}
    >
      {t(`salaries.cap.tiers.${over ?? "none"}`)}
    </span>
  );
}

/** "$3.2M under the tax", or past the last line, "$4.1M over the second apron". */
export function capDistance(
  position: CapPosition,
  payroll: number,
  levels: CapLevels,
  locale: Locale,
  t: Translate,
): string {
  if (position.next)
    return t("salaries.cap.under", {
      amount: formatMoney(position.next.by, locale),
      line: t(`salaries.cap.inline.${position.next.line}`),
    });
  return t("salaries.cap.over", {
    amount: formatMoney(payroll - levels.secondApron, locale),
    line: t("salaries.cap.inline.secondApron"),
  });
}

/** A line to the $10,000, since they sit a few million apart: "$200.43M", "2.0043亿美元". */
function lineAmount(usd: number, locale: Locale): string {
  if (locale === "zh") return `${numberFormat("zh-CN", { maximumFractionDigits: 4 }).format(usd / 1e8)}亿美元`;
  return `$${numberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(usd / 1e6)}M`;
}

/** The season's lines, lowest first, each with its mark: the key to the bars. */
export function CapLines({ levels, locale, t }: { levels: CapLevels; locale: Locale; t: Translate }) {
  const lines = [["minimum", undefined] as const, ...TICKED_LINES.map((line) => [line, LINE_TICK[line]] as const)];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-2xl bg-white/[0.03] px-4 py-3 sm:grid-cols-3 lg:grid-cols-5">
      {lines.map(([line, tick]) => (
        <div key={line} className="grid gap-0.5">
          <dt className="flex items-center gap-1.5 text-xs text-white/45">
            {tick ? (
              <span aria-hidden className={`h-3 w-0.5 rounded-full ${tick}`} />
            ) : (
              <span aria-hidden className="h-3 w-0.5" />
            )}
            {t(`salaries.cap.lines.${line}`)}
          </dt>
          <dd className="flex items-center gap-1.5 pl-2 text-sm font-semibold tabular-nums">
            {lineAmount(levels[line], locale)}
            {levels.projected && (
              <span className="rounded-full bg-white/[0.07] px-1.5 text-[10px] font-medium text-white/55">
                {t("salaries.cap.projected")}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
