import { BarChart3, Sparkles } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { StatTiles } from "@/features/players/components/stat-tiles";
import type { Translate } from "@/i18n/translator";
import { seasonLabel } from "@/lib/format";
import type { StatLine } from "@/lib/nba/types";
import type { SeasonPart, StatsSource } from "../api";
import { formatValue, PLAYER_COLUMNS } from "../columns";
import type { PlayerStats, StatWindow } from "../model";
import { windowLabel, WindowPicker } from "./window-picker";

const one = (v: number | undefined) => (v === undefined ? undefined : v.toFixed(1));

/** Box score averages in the shape the stat tiles show. */
export function toStatLine(s: PlayerStats): StatLine {
  return {
    gamesPlayed: String(s.games),
    gamesStarted: String(s.starts),
    minutes: one(s.min),
    points: one(s.pts),
    rebounds: one(s.reb),
    assists: one(s.ast),
    steals: one(s.stl),
    blocks: one(s.blk),
    turnovers: one(s.tov),
    fouls: one(s.pf),
    fieldGoalPct: one(s.fgPct),
    threePointPct: one(s.tpPct),
    freeThrowPct: one(s.ftPct),
    fieldGoals: `${one(s.fgm)}-${one(s.fga)}`,
    threePointers: `${one(s.tpm)}-${one(s.tpa)}`,
    freeThrows: `${one(s.ftm)}-${one(s.fta)}`,
    offensiveRebounds: one(s.oreb),
    defensiveRebounds: one(s.dreb),
    doubleDoubles: String(s.doubleDoubles),
    tripleDoubles: String(s.tripleDoubles),
    assistTurnoverRatio: s.astTo === undefined ? undefined : s.astTo.toFixed(1),
  };
}

/** The numbers the box score tiles don't show (they have AST/TO already). */
const ADVANCED_KEYS = new Set<string>([
  "plusMinus",
  "tsPct",
  "efgPct",
  "usgPct",
  "astPct",
  "rebPct",
  "orebPct",
  "drebPct",
  "stlPct",
  "blkPct",
  "tovPct",
  "gameScore",
  "threeRate",
  "ftRate",
]);
const ADVANCED = PLAYER_COLUMNS.filter((c) => ADVANCED_KEYS.has(c.key));

/**
 * A player's numbers for the chosen part of the season and window of games, with advanced stats.
 * Falls back to ESPN's season averages while the box scores are still loading.
 */
export function PlayerWindowCard({
  part,
  window,
  params,
  stats,
  source,
  espnSeason,
  espnSeasonLabel,
  career,
  t,
}: {
  part: SeasonPart;
  window: StatWindow;
  params: Record<string, string | undefined>;
  stats?: PlayerStats;
  source?: StatsSource;
  espnSeason?: StatLine;
  espnSeasonLabel?: string;
  career?: StatLine;
  t: Translate;
}) {
  const season = source ? seasonLabel(source.season) : espnSeasonLabel?.match(/^\d{4}-\d{2}/)?.[0];
  const title = [season, t(`statsView.${part}`), window === "season" ? undefined : windowLabel(window, t)]
    .filter(Boolean)
    .join(" · ");
  // Before this season's playoffs, the playoffs are last season's: say which.
  const lastPlayoffs =
    source?.part === "playoffs" && espnSeasonLabel && !espnSeasonLabel.startsWith(seasonLabel(source.season))
      ? t("statsView.playoffsOf", { season: seasonLabel(source.season) })
      : undefined;
  // ESPN's own season line until the box scores cover this player's season.
  const fallback = !stats && part === "regular" && window === "season" ? espnSeason : undefined;
  const line = stats ? toStatLine(stats) : fallback;
  return (
    <Card>
      <CardHeader
        title={title}
        icon={<BarChart3 className="size-4" />}
        action={
          source && (
            <FreshnessStamp
              at={source.checkedAt}
              cadence="minutes"
              verb="checked"
              source={t("sources.espnBoxScores")}
            />
          )
        }
      />
      <div className="mb-5">
        <WindowPicker part={part} window={window} params={params} playoffsLabel={lastPlayoffs} t={t} />
      </div>
      {line ? (
        <div className="grid gap-6">
          <StatTiles season={line} career={career} t={t} />
          {stats && (
            <section aria-label={t("statsView.advanced")}>
              <h3 className="mb-2.5 flex items-center gap-2 text-sm font-semibold tracking-wide text-white/60 uppercase">
                <Sparkles className="size-4 text-gold-400" />
                {t("statsView.advanced")}
              </h3>
              <dl className="grid grid-cols-3 gap-2 text-center sm:grid-cols-5">
                {ADVANCED.map((c) => {
                  const value = stats[c.key];
                  return (
                    <div
                      key={c.key}
                      title={t(`statCols.${c.key}.long`)}
                      className="flex flex-col-reverse rounded-2xl bg-white/[0.03] px-1 py-2.5"
                    >
                      <dt className="truncate px-1 text-xs text-white/45">{t(`statCols.${c.key}.short`)}</dt>
                      <dd className="font-semibold tabular">
                        {value === undefined ? "-" : formatValue(value, c.format)}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          )}
          {stats &&
            window !== "season" &&
            source &&
            source.games >= source.finished &&
            stats.games < Number(window) && (
              <p className="text-xs text-white/45">{t("statsView.playedOnly", { n: stats.games })}</p>
            )}
          {source && source.games < source.finished && (
            <p className="text-xs text-white/45">
              {t("statsView.partial", { games: source.games, finished: source.finished })}
            </p>
          )}
        </div>
      ) : (
        <p className="text-white/50">{t("statsView.noGames")}</p>
      )}
    </Card>
  );
}
