import type { Locale } from "@/i18n/config";
import type { Translate } from "@/i18n/translator";
import { formatMoney, seasonLabel } from "@/lib/format";
import type { Contract } from "@/lib/nba/types";

export function ContractDetails({ contract, locale, t }: { contract?: Contract; locale: Locale; t: Translate }) {
  if (!contract) return <p className="text-white/55">{t("player.noContract")}</p>;
  const history = contract.history.slice(0, 6);
  const max = Math.max(...history.map((h) => h.salary), 1);
  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-white/[0.05] p-4">
          <div className="text-xs text-white/50">{t("player.salaryThisSeason")}</div>
          <div className="mt-1 text-gradient text-[clamp(1.25rem,2.4vw,1.875rem)] leading-tight font-bold whitespace-nowrap tabular">
            {formatMoney(contract.salary, locale)}
          </div>
          <div className="text-xs text-white/40">{seasonLabel(contract.seasonYear)}</div>
        </div>
        <div className="rounded-3xl bg-white/[0.05] p-4">
          <div className="text-xs text-white/50">{t("player.yearsLeft")}</div>
          <div className="mt-1 text-3xl font-bold tabular">{contract.yearsRemaining}</div>
          <div className="text-xs text-white/40">{t("player.yearsLeftValue", { n: contract.yearsRemaining })}</div>
        </div>
      </div>
      {history.length > 1 && (
        <div>
          <h3 className="mb-3 text-xs font-medium text-white/50">{t("player.salaryHistory")}</h3>
          <ul className="grid gap-2">
            {history.map((h) => (
              <li key={h.seasonYear} className="grid grid-cols-[4.5rem_1fr_5.5rem] items-center gap-3 text-sm">
                <span className="text-white/55 tabular">{seasonLabel(h.seasonYear)}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-white/5">
                  <span
                    className="block h-full rounded-full bg-gradient-to-r from-court-500 to-gold-400"
                    style={{ width: `${Math.max(4, (h.salary / max) * 100)}%` }}
                  />
                </span>
                <span className="text-right font-medium tabular">{formatMoney(h.salary, locale)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
