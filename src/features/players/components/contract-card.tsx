import type { Locale } from "@/i18n/config";
import { cn } from "@/lib/cn";
import type { Translate } from "@/i18n/translator";
import { formatMoney, seasonLabel } from "@/lib/format";
import type { Contract } from "@/lib/nba/types";
import type { PlayerSeasonSalary } from "@/features/salaries/api";

/**
 * The player's contract (this season's salary, years left) and salary by season, with the league rank of
 * each season the salary rankings cover. Without a contract on ESPN's roster, the salary rankings alone
 * give the seasons they have.
 */
export function ContractDetails({
  contract,
  salaries = [],
  locale,
  t,
}: {
  contract?: Contract;
  /** The player's seasons in the salary rankings (the last five). */
  salaries?: PlayerSeasonSalary[];
  locale: Locale;
  t: Translate;
}) {
  if (!contract && !salaries.length) return <p className="text-white/55">{t("player.noContract")}</p>;
  const rank = new Map(salaries.map((s) => [s.end, s.entry.rank]));
  const history = contract
    ? contract.history.slice(0, 6)
    : salaries.map((s) => ({ seasonYear: s.end, salary: s.entry.salary }));
  const max = Math.max(...history.map((h) => h.salary), 1);
  const ranked = history.some((h) => rank.has(h.seasonYear));
  return (
    <div className="grid gap-5">
      {contract && (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
          <div className="rounded-3xl bg-white/[0.05] p-4">
            <div className="text-xs text-white/50">{t("player.salaryThisSeason")}</div>
            <div className="mt-1 text-gradient text-[clamp(1.25rem,2.4vw,1.875rem)] leading-tight font-bold whitespace-nowrap tabular">
              {formatMoney(contract.salary, locale)}
            </div>
            <div className="text-xs text-white/40">
              {[
                seasonLabel(contract.seasonYear),
                rank.has(contract.seasonYear) && t("player.leagueRank", { rank: rank.get(contract.seasonYear)! }),
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </div>
          <div className="rounded-3xl bg-white/[0.05] p-4">
            <div className="text-xs text-white/50">{t("player.yearsLeft")}</div>
            <div className="mt-1 text-3xl font-bold tabular">{contract.yearsRemaining}</div>
            <div className="text-xs text-white/40">{t("player.yearsLeftValue", { n: contract.yearsRemaining })}</div>
          </div>
        </div>
      )}
      {(history.length > 1 || !contract) && (
        <div>
          <h3 className="mb-3 text-xs font-medium text-white/50">{t("player.salaryHistory")}</h3>
          <ul className="grid gap-2">
            {history.map((h) => (
              <li
                key={h.seasonYear}
                className={cn(
                  "grid items-center gap-3 text-sm",
                  ranked ? "grid-cols-[4.5rem_1fr_5.5rem_3rem]" : "grid-cols-[4.5rem_1fr_5.5rem]",
                )}
              >
                <span className="text-white/55 tabular">{seasonLabel(h.seasonYear)}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-white/5">
                  <span
                    className="block h-full rounded-full bg-gradient-to-r from-court-500 to-gold-400"
                    style={{ width: `${Math.max(4, (h.salary / max) * 100)}%` }}
                  />
                </span>
                <span className="text-right font-medium tabular">{formatMoney(h.salary, locale)}</span>
                {ranked && (
                  <span className="text-right text-xs text-white/45 tabular">
                    {rank.has(h.seasonYear) && t("player.rankShort", { rank: rank.get(h.seasonYear)! })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
