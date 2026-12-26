import type { Translate } from "@/i18n/translator";
import type { StatLine } from "@/lib/nba/types";

const headline: (keyof StatLine)[] = ["points", "rebounds", "assists"];
const secondary: (keyof StatLine)[] = [
  "minutes",
  "fieldGoalPct",
  "threePointPct",
  "freeThrowPct",
  "steals",
  "blocks",
  "turnovers",
  "gamesPlayed",
];

export function StatTiles({ season, career, t }: { season?: StatLine; career?: StatLine; t: Translate }) {
  if (!season) return null;
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-3 gap-3">
        {headline.map((key) => (
          <div key={key} className="rounded-3xl bg-white/[0.05] p-4 text-center">
            <div className="text-4xl font-bold tabular sm:text-5xl">{season[key] ?? "-"}</div>
            <div className="mt-1 text-sm text-white/55">{t(`stats.${key}`)}</div>
            {career?.[key] && (
              <div className="mt-2 text-xs text-white/40">
                {t("player.career")} {career[key]}
              </div>
            )}
          </div>
        ))}
      </div>
      <dl className="grid grid-cols-4 gap-2 text-center">
        {secondary.map((key) => (
          <div key={key} className="rounded-2xl bg-white/[0.03] px-1 py-2.5">
            <dd className="font-semibold tabular">{season[key] ?? "-"}</dd>
            <dt className="truncate text-xs text-white/45">{t(`stats.${key}`)}</dt>
          </div>
        ))}
      </dl>
    </div>
  );
}
