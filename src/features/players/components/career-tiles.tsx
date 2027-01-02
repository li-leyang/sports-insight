import type { Locale } from "@/i18n/config";
import { intlLocale } from "@/i18n/config";
import type { Translate } from "@/i18n/translator";
import type { StatLine } from "@/lib/nba/types";
import type { FormerPlayerWiki } from "../all-time";
import { ShootingBars } from "./shooting-bars";
import { numberFormat } from "@/lib/intl";

const headline = [
  ["points", "pts"],
  ["rebounds", "reb"],
  ["assists", "ast"],
] as const;
const more: (keyof StatLine)[] = [
  "gamesPlayed",
  "minutes",
  "steals",
  "blocks",
  "turnovers",
  "fouls",
  "doubleDoubles",
  "tripleDoubles",
  "technicalFouls",
  "flagrantFouls",
  "ejections",
];
/** Per-game numbers among `more`; the rest are career totals. */
const perGame = new Set<keyof StatLine>(["minutes"]);

/**
 * A former player's career: points, rebounds and assists per game with their totals, shooting, and
 * the other career totals. ESPN's numbers cover about 1980 on; for earlier players the Wikipedia infobox
 * fills in what it lists.
 */
export function CareerTiles({
  averages,
  totals,
  wiki,
  locale,
  t,
}: {
  averages?: StatLine;
  totals?: StatLine;
  wiki?: FormerPlayerWiki;
  locale: Locale;
  t: Translate;
}) {
  const number = (v?: string | number) => {
    const n = typeof v === "number" ? v : Number(v?.replaceAll(",", ""));
    return Number.isFinite(n) ? numberFormat(intlLocale[locale]).format(n) : undefined;
  };
  const tiles = headline.map(([key, wikiKey]) => ({
    key,
    perGame: averages?.[key] ?? wiki?.stats[wikiKey]?.perGame?.toFixed(1),
    total: number(totals?.[key] ?? wiki?.stats[wikiKey]?.total),
  }));
  if (tiles.every((x) => !x.perGame && !x.total)) return <p className="text-white/50">{t("player.noCareerStats")}</p>;
  const values = { ...averages, ...totals, minutes: averages?.minutes };
  const shown = more.filter((key) => values[key] !== undefined && values[key] !== "");
  const fromWiki = !averages && !totals;
  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-3 gap-3">
        {tiles.map((x) => (
          <div key={x.key} className="rounded-3xl bg-white/[0.05] p-4 text-center">
            <div className="text-4xl font-bold tabular sm:text-5xl">{x.perGame ?? "-"}</div>
            <div className="mt-1 text-sm text-white/55">{t(`stats.${x.key}`)}</div>
            {x.total && (
              <div className="mt-2 text-xs text-white/40">
                {t("player.total")} {x.total}
              </div>
            )}
          </div>
        ))}
      </div>
      {averages && <ShootingBars stats={averages} t={t} />}
      {shown.length > 0 && (
        <dl className="grid grid-cols-3 gap-2 text-center sm:grid-cols-4">
          {shown.map((key) => (
            <div key={key} className="flex flex-col-reverse rounded-2xl bg-white/[0.03] px-1 py-2.5">
              <dt className="truncate px-1 text-xs text-white/45">
                {t(`stats.${key}`)}
                {perGame.has(key) ? ` (${t("player.perGame")})` : ""}
              </dt>
              <dd className="font-semibold tabular">{perGame.has(key) ? values[key] : number(values[key])}</dd>
            </div>
          ))}
        </dl>
      )}
      {fromWiki && <p className="text-xs text-white/40">{t("player.careerFromWikipedia")}</p>}
    </div>
  );
}
