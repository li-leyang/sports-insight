import type { Translate } from "@/i18n/translator";
import type { StatLine } from "@/lib/nba/types";

const shots = [
  { pct: "fieldGoalPct", made: "fieldGoals", label: "stats.fieldGoals", color: "bg-court-400" },
  { pct: "threePointPct", made: "threePointers", label: "stats.threePointers", color: "bg-sky-400" },
  { pct: "freeThrowPct", made: "freeThrows", label: "stats.freeThrows", color: "bg-mint-400" },
] as const;

/** Field goal, 3-point and free throw percentages as bars, with makes and attempts per game. */
export function ShootingBars({ stats, t }: { stats: StatLine; t: Translate }) {
  return (
    <ul className="grid gap-3.5">
      {shots.map((s) => {
        const pct = Number.parseFloat(stats[s.pct] ?? "");
        if (!Number.isFinite(pct)) return null;
        const [made, attempted] = (stats[s.made] ?? "").split("-");
        return (
          <li key={s.pct} className="grid gap-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium">{t(s.label)}</span>
              <span className="flex items-baseline gap-2">
                {made && attempted && (
                  <span className="text-xs text-white/45">{t("stats.madeAttempted", { made, attempted })}</span>
                )}
                <span className="font-bold tabular">{pct.toFixed(1)}%</span>
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
              <div className={`h-full rounded-full ${s.color}`} style={{ width: `${Math.min(pct, 100)}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
