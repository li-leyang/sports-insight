/**
 * The career path (career-path.ts) in words: how he arrived and left each team, the new deals in between, and
 * when he joined the team he is on now ("2023年7月 自由球员签约加盟").
 */
import type { Locale } from "@/i18n/config";
import { franchiseName, teamName } from "@/i18n/names";
import type { Translate } from "@/i18n/translator";
import { formatDay, seasonLabel } from "@/lib/format";
import type { Arrival, Departure, Stint, StintMove } from "./career-path";

/** A team's short name now, e.g. "Mavericks" or "独行侠". */
type TeamNamer = (teamId: string) => string;

export function teamNamer(teams: { id: string; name: string; shortName?: string }[], locale: Locale): TeamNamer {
  const byId = new Map(teams.map((t) => [t.id, t]));
  return (id) => {
    const team = byId.get(id);
    return teamName(team ?? { id, name: id }, locale, true);
  };
}

/** "Jul 2023" or "2023年7月" from `YYYY-MM-DD`; a year alone stays a year. */
export function monthOf(day: string, locale: Locale): string {
  if (day.length === 4) return locale === "zh" ? `${day}年` : day;
  return formatDay(day, locale, { weekday: undefined, day: undefined, year: "numeric", month: "short" });
}

export function arrivalText(arrival: Arrival, team: TeamNamer, t: Translate): string | undefined {
  switch (arrival.how) {
    case "unknown":
      return undefined;
    case "draft":
      return t("player.path.arrive.draft", { round: arrival.round, pick: arrival.pick });
    case "draftRights":
      return arrival.from
        ? t("player.path.arrive.draftRights", { team: team(arrival.from) })
        : t("player.path.arrive.draftRightsNoTeam");
    case "trade":
      return arrival.from
        ? t("player.path.arrive.trade", { team: team(arrival.from) })
        : t("player.path.arrive.tradeNoTeam");
    case "signAndTrade":
      return arrival.from
        ? t("player.path.arrive.signAndTrade", { team: team(arrival.from) })
        : t("player.path.arrive.tradeNoTeam");
    case "claimed":
      return t("player.path.arrive.claimed");
    case "signed": {
      const type = arrival.contract?.type;
      if (type === "twoWay") return t("player.path.arrive.twoWay");
      if (type === "tenDay") return t("player.path.arrive.tenDay");
      if (type === "restOfSeason") return t("player.path.arrive.restOfSeason");
      if (type === "rookie") return t("player.path.arrive.rookie");
      if (type === "exhibit10") return t("player.path.arrive.exhibit10");
      return t("player.path.arrive.signed");
    }
  }
}

export function departureText(departure: Departure, team: TeamNamer, t: Translate): string {
  if (departure.how === "trade")
    return departure.to
      ? t("player.path.leave.trade", { team: team(departure.to) })
      : t("player.path.leave.tradeNoTeam");
  return t(`player.path.leave.${departure.how}`);
}

export function moveText(move: StintMove, t: Translate): string {
  const type = move.contract?.type;
  switch (move.how) {
    case "extension":
      if (type === "rookieExtension") return t("player.path.move.rookieExtension");
      if (type === "veteranExtension") return t("player.path.move.veteranExtension");
      return t("player.path.move.extension");
    case "converted":
      return type === "twoWay" ? t("player.path.move.convertedTwoWay") : t("player.path.move.converted");
    case "signed":
      if (type === "tenDay") return t("player.path.move.tenDay");
      if (type === "restOfSeason") return t("player.path.move.restOfSeason");
      if (type === "rookie") return t("player.path.move.rookie");
      return t("player.path.move.signed");
    default:
      return t(`player.path.move.${move.how}`);
  }
}

/**
 * "2019-20 to now", "2016-17 to 2018-19", or one season; a stint without a game (a draft-night trade, a summer
 * between trades) by its dates. Undefined when nothing is known.
 */
export function periodText(stint: Stint, locale: Locale, t: Translate): string | undefined {
  const { firstSeason: first, lastSeason: last } = stint;
  if (!stint.rows.length && !stint.current && (stint.start || stint.end)) {
    const [from, to] = [stint.start, stint.end].map((d) => d && monthOf(d, locale));
    if (from && to && from !== to) return t("player.path.seasonRange", { from, to });
    return from ?? to;
  }
  if (first === undefined) return stint.current ? t("player.path.now") : undefined;
  const from = seasonLabel(first);
  if (stint.current) return t("player.path.sinceThen", { from });
  if (last === undefined || last === first) return t("player.path.oneSeason", { season: from });
  return t("player.path.seasonRange", { from, to: seasonLabel(last) });
}

/** Games in the stint's regular seasons. */
export function stintGames(stint: Stint): number {
  return stint.rows.reduce((n, r) => n + (Number(r.stats.gamesPlayed) || 0), 0);
}

/** The team's names at the time that aren't today's, in the current language ("then the Seattle SuperSonics"). */
export function eraNames(stint: Stint, today: string | undefined, locale: Locale): string[] {
  return stint.names.filter((n) => n !== today).map((n) => franchiseName(n, locale));
}

/**
 * When and how he joined his team: "2023年7月 自由球员签约加盟" or "Traded from the Mavericks, Feb 2025"; only
 * the season when the notes don't say ("With the team since 2019-20").
 */
export function joinedText(stint: Stint, team: TeamNamer, locale: Locale, t: Translate): string | undefined {
  const how = arrivalText(stint.arrival, team, t);
  const date = stint.start && monthOf(stint.start, locale);
  if (how && date) return t("player.path.dated", { how, date });
  if (how) return how;
  if (stint.firstSeason !== undefined) return t("player.path.sinceSeason", { season: seasonLabel(stint.firstSeason) });
  return undefined;
}
