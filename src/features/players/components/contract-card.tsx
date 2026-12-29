import type { Locale } from "@/i18n/config";
import { cn } from "@/lib/cn";
import type { Translate } from "@/i18n/translator";
import { formatMoney, seasonLabel } from "@/lib/format";
import type { Contract } from "@/lib/nba/types";
import type { PlayerSeasonSalary } from "@/features/salaries/api";
import { MARK_TEXT, MARK_TONE } from "@/features/salaries/marks";
import { salaryHistory } from "@/features/salaries/model";

/**
 * The player's contract (this season's salary, years left) and salary by season, with numbers, league ranks and
 * marks the same as the Salaries page for the seasons it offers: the seasons ahead his contract runs (options and
 * guarantees marked, then the free agency it ends in), this one and the four before; older seasons come from
 * ESPN's contract history. Without a contract on ESPN's roster, the seasons the salary rankings have still show.
 */
export function ContractDetails({
  contract,
  salaries,
  locale,
  t,
}: {
  contract?: Contract;
  /** The seasons the salary rankings cover, and the player's in them. */
  salaries?: { covered: number[]; seasons: PlayerSeasonSalary[] };
  locale: Locale;
  t: Translate;
}) {
  const covered = salaries?.covered ?? [];
  const thisSeason = covered[0];
  const all = salaryHistory(
    covered,
    (salaries?.seasons ?? []).map((s) => ({
      end: s.end,
      salary: s.entry.salary,
      rank: s.entry.rank,
      mark: s.entry.mark,
    })),
    contract?.history,
  );
  // Every season ahead, then this one and five more.
  const ahead = all.filter((h) => thisSeason !== undefined && h.seasonYear > thisSeason);
  const history = [...ahead, ...all.filter((h) => !ahead.includes(h)).slice(0, 6)];
  if (!contract && !history.length) return <p className="text-white/55">{t("player.noContract")}</p>;
  // This season as the Salaries page has it, or the contract's when the rankings don't have him.
  const now = contract && history.find((h) => h.seasonYear === contract.seasonYear);
  // The contract as the Salaries page counts it: the latest season it covers says how it ends.
  const latest = salaries?.seasons.find((s) => s.end >= (thisSeason ?? Infinity));
  const current = salaries?.seasons.find((s) => s.end === thisSeason)?.entry.terms;
  const yearsLeft = current ? current.later.length + 1 : contract?.yearsRemaining;
  const freeAgent = latest?.entry.terms &&
    latest.entry.terms.later.length === 0 && {
      seasonYear: latest.end + 1,
      kind: latest.entry.terms.freeAgent,
    };
  const max = Math.max(...history.map((h) => h.salary), 1);
  const ranked = history.some((h) => h.rank);
  return (
    <div className="grid gap-5">
      {contract && (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
          <div className="rounded-3xl bg-white/[0.05] p-4">
            <div className="text-xs text-white/50">{t("player.salaryThisSeason")}</div>
            <div className="mt-1 text-gradient text-[clamp(1.25rem,2.4vw,1.875rem)] leading-tight font-bold whitespace-nowrap tabular">
              {formatMoney(now?.salary ?? contract.salary, locale)}
            </div>
            <div className="text-xs text-white/40">
              {[seasonLabel(contract.seasonYear), now?.rank && t("player.leagueRank", { rank: now.rank })]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </div>
          <div className="rounded-3xl bg-white/[0.05] p-4">
            <div className="text-xs text-white/50">{t("player.yearsLeft")}</div>
            <div className="mt-1 text-3xl font-bold tabular">{yearsLeft}</div>
            <div className="text-xs text-white/40">{t("player.yearsLeftValue", { n: yearsLeft ?? 0 })}</div>
          </div>
        </div>
      )}
      {(history.length > 1 || !contract) && (
        <div>
          <h3 className="mb-3 text-xs font-medium text-white/50">{t("player.salaryHistory")}</h3>
          <ul className="grid gap-2">
            {freeAgent && (
              <li
                className={cn(
                  "grid items-center gap-3 text-sm",
                  ranked ? "grid-cols-[4.5rem_1fr_5.5rem_3rem]" : "grid-cols-[4.5rem_1fr_5.5rem]",
                )}
              >
                <span className="text-white/55 tabular">{seasonLabel(freeAgent.seasonYear)}</span>
                <span>
                  <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", MARK_TONE[freeAgent.kind])}>
                    {t(`salaries.filters.${freeAgent.kind}`)}
                  </span>
                </span>
              </li>
            )}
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
                    className="block h-full rounded-full bg-gradient-to-r from-court-500 to-sun"
                    style={{ width: `${Math.max(4, (h.salary / max) * 100)}%` }}
                  />
                </span>
                <span className="grid justify-items-end leading-tight">
                  <span className={cn("font-medium tabular", h.mark && MARK_TEXT[h.mark])}>
                    {formatMoney(h.salary, locale)}
                  </span>
                  {h.mark && (
                    <span className={cn("text-[11px] font-medium whitespace-nowrap", MARK_TEXT[h.mark])}>
                      {t(`salaries.tags.${h.mark}`)}
                    </span>
                  )}
                </span>
                {ranked && (
                  <span className="text-right text-xs text-white/45 tabular">
                    {h.rank && t("player.rankShort", { rank: h.rank })}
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
