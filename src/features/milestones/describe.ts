/**
 * Milestones in words, in either language, for the pages (server and browser alike) and the prep's grounding:
 * each item or alert as one line, with its basis (the totals and the rule it comes from, where the numbers
 * come from and when they were read) and any warning. Every number is one the model worked out; nothing here
 * adds one.
 */
import { intlLocale, type Locale } from "@/i18n/config";
import { injuryStatusName, opponentName } from "@/i18n/names";
import type { Translate } from "@/i18n/translator";
import { formatDay, seasonLabel } from "@/lib/format";
import type { Alert, Baseline, CareerStat, High, Item, Stat, Streak } from "./model";
import { STREAK_STAT } from "./model";
import { dateTimeFormat, numberFormat } from "@/lib/intl";

export interface Described {
  text: string;
  /**
   * The one short line always shown under it, in parts ("生涯 2,208 记三分", "近 10 场场均 1.6 记三分"): the total and
   * his form, or what tonight needs. The page keeps each part whole and puts a dot between them.
   */
  key: string[];
  /** What it is measured from beyond the key line, a line each: shown on request. */
  basis: string[];
  /** When the numbers may be off: a line each, shown in amber. */
  warnings: string[];
}

export interface DescribeContext {
  t: Translate;
  locale: Locale;
  /** A player's name as the page shows it (the site's Chinese name on the Chinese page). */
  name: (playerId: string) => string;
  /** An all-time list's other player, by ESPN id (the site's Chinese name) or the list's own name. */
  otherName: (other: { espnId?: string; name: string; zh?: string }) => string;
  /** The reader's time zone, for when the numbers were read; the browser's when not given. */
  timeZone?: string;
}

const count = (n: number, locale: Locale, digits = 0) =>
  numberFormat(intlLocale[locale], { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);

/**
 * A number of something: "12 points", "1 rebound"; in Chinese "12 分", and round ten thousands the way the press
 * writes them, "4.5 万分".
 */
export function amount(stat: CareerStat, n: number, { t, locale }: Pick<DescribeContext, "t" | "locale">): string {
  const unit = t(n === 1 ? `milestones.units.${stat}.one` : `milestones.units.${stat}.other`);
  // A no-break space: "33 分" never splits across lines.
  if (locale === "zh" && n >= 10_000 && n % 1000 === 0) return `${n / 10_000}\u00a0万${unit}`;
  return `${count(n, locale)}\u00a0${unit}`;
}

/** A game's day in US Eastern time, where the league dates its games: "Dec 25" / "12月25日". */
function gameDay(iso: string, locale: Locale): string {
  return dateTimeFormat(intlLocale[locale], {
    month: "short",
    day: "numeric",
    year: new Date(iso).getUTCFullYear() === new Date().getUTCFullYear() ? undefined : "numeric",
    timeZone: "America/New_York",
  }).format(new Date(iso));
}

/**
 * When the numbers were read, in the reader's time zone: "Jan 2, 10:32 AM" / "1月2日 10:32", with no-break spaces,
 * so a wrapping line never leaves "AM" on its own.
 */
function readAt(iso: string, locale: Locale, timeZone?: string): string {
  return dateTimeFormat(intlLocale[locale], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: locale === "zh" ? "h23" : undefined,
    timeZone,
  })
    .format(new Date(iso))
    .replace(/\s/g, "\u00a0");
}

function totalBasis(stat: CareerStat, b: Baseline, ctx: DescribeContext): string {
  const vars = {
    total: amount(stat, b.career[stat], ctx),
    before: amount(stat, b.before[stat], ctx),
    season: amount(stat, b.season[stat], ctx),
    games: b.season.gp,
  };
  if (b.before.gp === 0) return ctx.t("milestones.basis.totalRookie", vars);
  return ctx.t(stat === "gp" ? "milestones.basis.totalGames" : "milestones.basis.total", vars);
}

/** His recent form in a few words: "近 10 场场均 1.6 记三分" / "Last 10: 1.6 3-pointers a game". */
/** His career total in a few words: "生涯 2,208 记三分" / "Career 2,208 3-pointers". */
const careerShort = (stat: CareerStat, b: Baseline, ctx: DescribeContext) =>
  stat === "gp"
    ? ctx.t("milestones.key.games", { n: count(b.career.gp, ctx.locale) })
    : ctx.t("milestones.key.career", { total: amount(stat, b.career[stat], ctx) });

function formShort(stat: Stat, b: Baseline, ctx: DescribeContext): string | undefined {
  const { form } = b;
  if (!form) return undefined;
  const avg = ctx.t("milestones.basis.average", {
    n: count(form.avg[stat], ctx.locale, 1),
    unit: ctx.t(`milestones.units.${stat}.other`),
  });
  if (form.basis === "career" || !form.max) return ctx.t("milestones.basis.formCareer", { avg });
  return ctx.t("milestones.key.form", { n: form.games, avg });
}

/** The key line's parts, those there are. */
const keyLine = (...parts: (string | undefined)[]) => parts.filter((p): p is string => Boolean(p));

function formBasis(stat: Stat, b: Baseline, ctx: DescribeContext): string | undefined {
  const { form } = b;
  if (!form) return undefined;
  const avg = ctx.t("milestones.basis.average", {
    n: count(form.avg[stat], ctx.locale, 1),
    unit: ctx.t(`milestones.units.${stat}.other`),
  });
  if (form.basis === "career" || !form.max) return ctx.t("milestones.basis.formCareer", { avg });
  return ctx.t(form.spansSeasons ? "milestones.basis.formSpans" : "milestones.basis.form", {
    n: form.games,
    avg,
    max: amount(stat, form.max[stat], ctx),
  });
}

function highBasis(high: High, ctx: DescribeContext): string {
  const vars = { date: gameDay(high.date, ctx.locale), opponent: highOpponent(high, ctx), times: high.times };
  const when = high.times > 1 ? ctx.t("milestones.basis.highTimes", vars) : ctx.t("milestones.basis.highWhen", vars);
  return ctx.t("milestones.basis.high", { when });
}

/** The team a high came against, in the page's language: "活塞" / "Pistons". */
function highOpponent(high: High, ctx: DescribeContext): string {
  if (!high.opponent) return "-";
  return opponentName({ id: high.opponentId, abbreviation: high.opponent, name: high.opponentName }, ctx.locale);
}

/** When a high came, for the key line: "2026年12月12日对阵开拓者". */
const highWhen = (high: High, ctx: DescribeContext) =>
  ctx.t("milestones.basis.highWhen", { date: gameDay(high.date, ctx.locale), opponent: highOpponent(high, ctx) });

/**
 * Where an all-time list is from: Wikipedia's (English) page by its title on the English page, by the list it is
 * on the Chinese one, as of its date; or added up from ESPN since a season.
 */
function boardBasis(
  stat: Stat,
  board: { source: string; asOf?: string; since?: number },
  ctx: DescribeContext,
): string {
  const list = ctx.t(`milestones.board.${stat}`);
  if (board.source === "ESPN")
    return ctx.t("milestones.basis.boardEspn", { board: list, season: seasonLabel(board.since ?? 2001) });
  return board.asOf
    ? ctx.t("milestones.basis.board", {
        title: board.source,
        board: list,
        date: formatDay(board.asOf, ctx.locale, { weekday: undefined, year: "numeric" }),
      })
    : ctx.t("milestones.basis.boardNoDate", { title: board.source, board: list });
}

/** The warnings every line of a player's shares: ESPN's totals and game log disagreeing, or still catching up. */
function checkLines(b: Baseline, ctx: DescribeContext): { basis: string[]; warnings: string[] } {
  if (!b.check.ok) return { basis: [], warnings: [ctx.t("milestones.basis.mismatch")] };
  return {
    basis:
      b.check.lag === 1
        ? [ctx.t("milestones.basis.lagOne")]
        : b.check.lag > 1
          ? [ctx.t("milestones.basis.lag", { n: b.check.lag })]
          : [],
    warnings: [],
  };
}

const streakCond = (streak: Streak, ctx: DescribeContext) => ctx.t(`milestones.streak.${streak.key}`);

/** One item within reach before the game, with its basis. `fetchedAt` is when ESPN was read for the player. */
export function describeItem(
  item: Item,
  b: Baseline,
  fetchedAt: string,
  ctx: DescribeContext,
  injury?: string,
): Described {
  const { t } = ctx;
  const name = ctx.name(item.playerId);
  const basis: string[] = [];
  const warnings: string[] = [];
  let text: string;
  let key: string[] = [];
  switch (item.kind) {
    case "threshold": {
      text =
        item.stat === "gp"
          ? t("milestones.item.games", { name, target: count(item.target, ctx.locale) })
          : t("milestones.item.threshold", {
              name,
              needed: amount(item.stat, item.needed, ctx),
              target: amount(item.stat, item.target, ctx),
            });
      basis.push(totalBasis(item.stat, b, ctx));
      if (item.stat !== "gp") basis.push(formBasis(item.stat, b, ctx) ?? "");
      key = keyLine(careerShort(item.stat, b, ctx), item.stat === "gp" ? undefined : formShort(item.stat, b, ctx));
      break;
    }
    case "rank": {
      const other = ctx.otherName(item.other);
      text = t("milestones.item.rank", {
        name,
        needed: amount(item.stat, item.needed, ctx),
        other,
        rank: item.rank,
        board: t(`milestones.board.${item.stat}`),
      });
      const tie =
        item.needed === 1
          ? t("milestones.basis.level", { other })
          : t("milestones.basis.tie", { tie: amount(item.stat, item.needed - 1, ctx), other });
      basis.push(`${totalBasis(item.stat, b, ctx)}; ${tie}`);
      basis.push(formBasis(item.stat, b, ctx) ?? "");
      basis.push(boardBasis(item.stat, item.board, ctx));
      key = keyLine(careerShort(item.stat, b, ctx), formShort(item.stat, b, ctx));
      if (item.other.active) warnings.push(t("milestones.basis.otherActive", { other }));
      break;
    }
    case "streak": {
      const cond = streakCond(item.streak, ctx);
      text = t(item.streak.atLeast ? "milestones.item.streakAtLeast" : "milestones.item.streak", {
        name,
        cond,
        n: item.streak.length,
      });
      const need = STREAK_STAT[item.streak.key];
      const next = need
        ? t("milestones.basis.streakNext", { needed: amount(need.stat, need.needs, ctx) })
        : t("milestones.basis.streakNextAny", { cond, n: item.streak.length + 1 });
      basis.push(t("milestones.basis.streak"));
      if (need) basis.push(formBasis(need.stat, b, ctx) ?? "");
      key = keyLine(next, need && formShort(need.stat, b, ctx));
      break;
    }
    case "high": {
      text = t(item.scope === "career" ? "milestones.item.highCareer" : "milestones.item.highSeason", {
        name,
        value: amount(item.stat, item.high.value, ctx),
      });
      basis.push(highBasis(item.high, ctx));
      basis.push(formBasis(item.stat, b, ctx) ?? "");
      if (item.scope === "career" && !b.complete) warnings.push(t("milestones.basis.incomplete"));
      key = keyLine(highWhen(item.high, ctx), formShort(item.stat, b, ctx));
      break;
    }
  }
  const checked = checkLines(b, ctx);
  if (injury) warnings.push(t("milestones.basis.injury", { status: injuryStatusName(injury, ctx.locale) }));
  basis.push(...checked.basis, t("milestones.basis.asOf", { time: readAt(fetchedAt, ctx.locale, ctx.timeZone) }));
  return { text, key, basis: basis.filter(Boolean), warnings: [...warnings, ...checked.warnings] };
}

/** One alert during the game, with its basis. */
export function describeAlert(alert: Alert, b: Baseline, fetchedAt: string, ctx: DescribeContext): Described {
  const { t } = ctx;
  const name = ctx.name(alert.playerId);
  const basis: string[] = [];
  const warnings: string[] = [];
  let text: string;
  let key: string[] = [];
  switch (alert.kind) {
    case "threshold": {
      const vars = {
        name,
        target: alert.stat === "gp" ? count(alert.target, ctx.locale) : amount(alert.stat, alert.target, ctx),
        needed: amount(alert.stat, alert.needed, ctx),
        tonight: amount(alert.stat, alert.tonight, ctx),
      };
      text =
        alert.stat === "gp"
          ? t("milestones.alert.gamesReached", vars)
          : t(alert.status === "reached" ? "milestones.alert.reached" : "milestones.alert.thresholdNear", vars);
      basis.push(totalBasis(alert.stat, b, ctx));
      if (alert.stat !== "gp") {
        key = [t("milestones.basis.now", { total: amount(alert.stat, alert.total, ctx), tonight: vars.tonight })];
      } else key = [careerShort("gp", b, ctx)];
      break;
    }
    case "rank": {
      const other = ctx.otherName(alert.other);
      const vars = {
        name,
        other,
        rank: alert.rank,
        board: t(`milestones.board.${alert.stat}`),
        needed: amount(alert.stat, alert.needed, ctx),
      };
      text = t(
        alert.status === "passed"
          ? "milestones.alert.passed"
          : alert.status === "tied"
            ? "milestones.alert.rankTied"
            : "milestones.alert.rankNear",
        vars,
      );
      key = [
        t("milestones.basis.now", {
          total: amount(alert.stat, alert.total, ctx),
          tonight: amount(alert.stat, alert.tonight, ctx),
        }),
      ];
      basis.push(totalBasis(alert.stat, b, ctx));
      basis.push(
        t("milestones.basis.otherTotal", { other, total: amount(alert.stat, alert.other.total, ctx) }),
        boardBasis(alert.stat, alert.board, ctx),
      );
      if (alert.other.active) warnings.push(t("milestones.basis.otherActive", { other }));
      break;
    }
    case "high": {
      const vars = {
        name,
        scope: t(`milestones.scope.${alert.scope}`),
        value: amount(alert.stat, alert.high.value, ctx),
        needed: amount(alert.stat, alert.needed, ctx),
        tonight: t(`milestones.tonight.${alert.stat}`, { n: amount(alert.stat, alert.tonight, ctx) }),
      };
      text = t(
        alert.status === "broken"
          ? "milestones.alert.highBroken"
          : alert.status === "tied"
            ? "milestones.alert.highTied"
            : "milestones.alert.highNear",
        vars,
      );
      basis.push(highBasis(alert.high, ctx));
      if (alert.alsoSeason) basis.push(t("milestones.basis.alsoSeason"));
      key = [
        t(alert.status === "broken" ? "milestones.key.oldHigh" : "milestones.key.high", {
          when: highWhen(alert.high, ctx),
        }),
      ];
      if (!alert.complete) warnings.push(t("milestones.basis.incomplete"));
      break;
    }
    case "streak": {
      const cond = streakCond(alert.streak, ctx);
      const need = STREAK_STAT[alert.streak.key];
      const vars = { name, cond, n: alert.streak.length };
      text =
        alert.status === "extended"
          ? t("milestones.alert.streakExtended", vars)
          : alert.status === "ended"
            ? t("milestones.alert.streakEnded", vars)
            : need && alert.needed !== undefined
              ? t("milestones.alert.streakNear", {
                  ...vars,
                  n: alert.streak.length + 1,
                  needed: amount(need.stat, alert.needed, ctx),
                })
              : t("milestones.alert.streakPending", vars);
      basis.push(t("milestones.basis.streak"));
      key = [t("milestones.key.streak")];
      break;
    }
  }
  const checked = checkLines(b, ctx);
  basis.push(...checked.basis, t("milestones.basis.asOf", { time: readAt(fetchedAt, ctx.locale, ctx.timeZone) }));
  return { text, key, basis: basis.filter(Boolean), warnings: [...warnings, ...checked.warnings] };
}
