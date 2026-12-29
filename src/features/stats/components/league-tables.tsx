import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { seasonEndYear } from "@/features/calendar/model";
import { allTimePlayer, headshotUrl } from "@/features/players/all-time";
import type { Locale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import { playerName } from "@/i18n/player-names";
import type { Translate } from "@/i18n/translator";
import { getTeamRanks, getTeams } from "@/lib/espn/client";
import { seasonLabel } from "@/lib/format";
import { leagueStats, type SeasonPart } from "../api";
import { type Column, PLAYER_COLUMNS, TEAM_COLUMNS } from "../columns";
import type { StatWindow } from "../model";
import type { Filter, TableRow } from "../table";
import { LiveWindowPicker } from "./live-window-picker";
import { StatTable, type TeamOption } from "./stat-table";

/** Values in column order, rounded to keep the page small; null for missing. */
function valuesOf(stats: object | undefined, columns: readonly Column[]): (number | null)[] | undefined {
  if (!stats) return undefined;
  const read = stats as Record<string, number | undefined>;
  return columns.map((c) => {
    const v = read[c.key];
    return v === undefined || !Number.isFinite(v) ? null : Math.round(v * 1000) / 1000;
  });
}

const PLAYER_DEFAULTS: { sort: string; filters: Filter[] } = {
  sort: "pts",
  // Rotation players: enough minutes for per-game numbers and rates to mean something.
  filters: [{ key: "min", op: "gte", value: 15 }],
};
const TEAM_DEFAULTS: { sort: string; filters: Filter[] } = { sort: "winPct", filters: [] };

/**
 * Rankings' players or teams: the window picker, when the numbers were checked, and the filterable table.
 * Before this season's playoffs, "Playoffs" shows last season's.
 */
export async function LeagueTable({
  kind,
  part,
  window,
  today,
  locale,
  t,
}: {
  kind: "players" | "teams";
  part: SeasonPart;
  window: StatWindow;
  today: string;
  locale: Locale;
  t: Translate;
}) {
  const [league, espnTeams, standings] = await Promise.all([
    leagueStats(part, window, today),
    getTeams(),
    getTeamRanks(),
  ]);
  const byId = new Map(espnTeams.map((team) => [team.id, team]));
  const teams: TeamOption[] = espnTeams
    .map((team) => ({
      id: team.id,
      name: teamName(team, locale, true),
      logo: team.logo,
      conference: standings[team.id]?.conference,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const { source } = league;
  const lastPlayoffs = source.part === "playoffs" && source.season < seasonEndYear(today);
  const columns = kind === "players" ? PLAYER_COLUMNS : TEAM_COLUMNS;

  let rows: TableRow[];
  if (kind === "players") {
    const before = new Map(league.playersWeekAgo?.map((r) => [r.id, r.stats]));
    rows = league.players.map((r) => ({
      id: r.id,
      name: playerName({ id: r.id, name: r.name }, locale),
      href: localePath(locale, `/players/${r.id}`),
      image: allTimePlayer(r.id)?.photo ? headshotUrl(r.id) : undefined,
      teamId: r.teamId,
      teamLabel: byId.get(r.teamId)?.abbreviation,
      values: valuesOf(r.stats, columns) ?? [],
      weekAgo: valuesOf(before.get(r.id), columns),
    }));
  } else {
    const before = new Map(league.teamsWeekAgo?.map((r) => [r.id, r.stats]));
    rows = league.teams.flatMap((r) => {
      const team = byId.get(r.id);
      if (!team) return [];
      return [
        {
          id: r.id,
          name: teamName(team, locale, true),
          href: localePath(locale, `/teams/${r.id}`),
          image: team.logo,
          teamId: r.id,
          teamLabel: `${r.stats.wins}-${r.stats.losses}`,
          values: valuesOf(r.stats, columns) ?? [],
          weekAgo: valuesOf(before.get(r.id), columns),
        },
      ];
    });
  }

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <LiveWindowPicker
          part={part}
          window={window}
          playoffsLabel={lastPlayoffs ? t("statsView.playoffsOf", { season: seasonLabel(source.season) }) : undefined}
        />
        <FreshnessStamp
          at={source.checkedAt}
          cadence={source.season === seasonEndYear(today) ? "minutes" : "final"}
          verb="checked"
          source={t("sources.espnBoxScores")}
        />
      </div>
      <div className="min-w-0 rounded-[var(--radius-card)] bg-ink-900 p-4 ring-1 ring-white/[0.06] sm:p-5">
        {rows.length ? (
          <StatTable
            // Each view starts from its own URL state and defaults.
            key={kind}
            kind={kind}
            columns={columns.map((c) => ({ ...c }))}
            rows={rows}
            teams={teams}
            defaults={kind === "players" ? PLAYER_DEFAULTS : TEAM_DEFAULTS}
          />
        ) : (
          <p className="py-6 text-center text-white/50">{t("statsView.noGames")}</p>
        )}
        <p className="mt-4 text-xs text-white/40">
          {source.games < source.finished
            ? t("statsView.partial", { games: source.games, finished: source.finished })
            : t("statsView.fromBoxScores", { n: source.games })}
        </p>
      </div>
    </div>
  );
}
