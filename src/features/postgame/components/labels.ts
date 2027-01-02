import { intlLocale, type Locale } from "@/i18n/config";
import type { Translate } from "@/i18n/translator";
import { timeZoneName } from "@/lib/time-zone-name";
import { dateTimeFormat } from "@/lib/intl";

/** "OT", "2OT" / "加时", "第2个加时". */
function overtimeName(ot: number, locale: Locale): string {
  if (locale === "zh") return ot === 1 ? "加时" : `第${ot}个加时`;
  return ot === 1 ? "OT" : `${ot}OT`;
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
  return dateTimeFormat(intlLocale[locale], { hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

/** A player's name in her language: the site's Chinese name in Chinese, when it has one. */
export function rosterName(p: { name: string; zh?: string }, locale: Locale): string {
  return locale === "zh" ? (p.zh ?? p.name) : p.name;
}

/**
 * The game moment a set was written at, as she reads it: "第4节 3:00" / "Q4 3:00", "第3节结束" / "End of Q3",
 * "加时 1:12" / "OT 1:12", "终场" / "Final".
 */
export function momentLabel(
  snapshot: { state?: string; period?: number; clock?: string } | undefined,
  locale: Locale,
): string {
  const zh = locale === "zh";
  if (!snapshot || snapshot.state === "post") return zh ? "终场" : "Final";
  const period = snapshot.period ?? 1;
  const name = period <= 4 ? (zh ? `第${period}节` : `Q${period}`) : overtimeName(period - 4, locale);
  const clock = snapshot.clock ?? "";
  if (!clock || /^0(?::00|\.0)?$/.test(clock)) return zh ? `${name}结束` : `End of ${name}`;
  return `${name} ${clock}`;
}

/** The score as it stood: "GS 98-101 PHX". */
export function scoreLabel(snapshot: {
  home?: { abbreviation: string; score: number };
  away?: { abbreviation: string; score: number };
}): string {
  const { home, away } = snapshot;
  return home && away ? `${away.abbreviation} ${away.score}-${home.score} ${home.abbreviation}` : "";
}

/** Time zones that read as Beijing time in Chinese. */
const CHINA = new Set(["Asia/Shanghai", "Asia/Chongqing", "Asia/Harbin", "Asia/Urumqi", "PRC"]);

/**
 * When something comes back, in her own time zone (the device's, unless given), with the zone named: "北京时间下午
 * 4 点" / "at 4 PM Beijing time", with "明天" / "tomorrow" when it is not today there, and the coming midnight as
 * midnight ("洛杉矶时间午夜 12 点" / "at midnight PT"). The English reads after "It's back".
 */
export function resetLabel(iso: string, locale: Locale, now = Date.now(), timeZone?: string): string {
  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const at = new Date(iso);
  const dayOf = (d: Date) =>
    dateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const tomorrow = dayOf(at) !== dayOf(new Date(now));
  const parts = Object.fromEntries(
    dateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  const china = CHINA.has(zone);
  // The site's names for zones ("北京时间", "美西时间", "PST"), the same as by tip-off times.
  const zoneZh = timeZoneName(at, zone, "zh");
  const midnight = hour === 0 && minute === 0 && at.getTime() - now <= 24 * 60 * 60_000;
  if (locale === "zh") {
    if (midnight) return `${zoneZh}午夜 12 点`;
    const period = hour < 6 ? "凌晨" : hour < 12 ? "上午" : hour < 13 ? "中午" : hour < 18 ? "下午" : "晚上";
    const h12 = hour % 12 === 0 && hour !== 0 ? 12 : hour % 12;
    const time = `${period} ${h12} 点${minute ? ` ${minute} 分` : ""}`;
    return `${zoneZh}${tomorrow ? "明天" : ""}${time}`;
  }
  const h12 = hour % 12 || 12;
  const time = `${h12}${minute ? `:${String(minute).padStart(2, "0")}` : ""} ${hour < 12 ? "AM" : "PM"}`;
  const zoneEn = china ? "Beijing time" : timeZoneName(at, zone, "en");
  if (midnight) return `at midnight ${zoneEn}`;
  return `${tomorrow ? "tomorrow " : ""}at ${time} ${zoneEn}`;
}
