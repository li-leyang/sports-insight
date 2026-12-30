import { intlLocale, type Locale } from "@/i18n/config";
import type { Translate } from "@/i18n/translator";
import { overtimeOf, type SetCheckpoint } from "../checkpoints";

/** "OT", "2OT" / "加时", "第2个加时". */
function overtimeName(ot: number, locale: Locale): string {
  if (locale === "zh") return ot === 1 ? "加时" : `第${ot}个加时`;
  return ot === 1 ? "OT" : `${ot}OT`;
}

/** A checkpoint as the timeline and the sets name it: "Q3 end", "Q4 5:00", "OT 2:00", "2OT end", "Final". */
export function checkpointLabel(id: SetCheckpoint, t: Translate, locale: Locale): string {
  const ot = overtimeOf(id);
  if (ot) {
    const name = overtimeName(ot.ot, locale);
    return ot.at === "end"
      ? t("postgame.checkpoint.otEnd", { ot: name })
      : t("postgame.checkpoint.ot2min", { ot: name });
  }
  if (id === "q3_end") return t("postgame.checkpoint.q3_end");
  if (id === "q4_5min") return t("postgame.checkpoint.q4_5min");
  if (id === "q4_3min") return t("postgame.checkpoint.q4_3min");
  if (id === "final") return t("postgame.checkpoint.final");
  return t("postgame.checkpoint.manual");
}

/** A note's stamp: "Q4 3:12 · 98-95" / "第4节 3:12 · 98-95". */
export function stampLabel(
  n: { period?: number; clock?: string; awayScore?: number; homeScore?: number; state: string },
  abbr: { away: string; home: string },
  t: Translate,
  locale: Locale,
): string {
  if (n.state === "pre" || !n.period) return t("postgame.notes.beforeTip");
  const period =
    n.state === "post"
      ? t("postgame.notes.afterFinal")
      : n.period <= 4
        ? locale === "zh"
          ? `第${n.period}节 ${n.clock ?? ""}`.trim()
          : `Q${n.period} ${n.clock ?? ""}`.trim()
        : `${overtimeName(n.period - 4, locale)} ${n.clock ?? ""}`.trim();
  if (n.awayScore === undefined || n.homeScore === undefined) return period;
  return `${period} · ${abbr.away} ${n.awayScore}-${n.homeScore} ${abbr.home}`;
}

/** A time of day in her words, for "try again at 7:42 PM". Empty without one. */
export function timeOf(iso: string | undefined, locale: Locale): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat(intlLocale[locale], { hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

/** A player's name in her language: the site's Chinese name in Chinese, when it has one. */
export function rosterName(p: { name: string; zh?: string }, locale: Locale): string {
  return locale === "zh" ? (p.zh ?? p.name) : p.name;
}
