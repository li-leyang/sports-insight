"use client";

import { AlertTriangle, ShieldAlert } from "lucide-react";
import { useI18n } from "@/i18n/client";
import type { Locale } from "@/i18n/config";
import { cityName } from "@/i18n/names";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import type { WeatherAlert } from "../alerts";
import { nwsEventName } from "../nws-events";

/** An alert's name: the forecast's kind ("Heavy snow"), or the NWS event ("Winter Storm Warning"). */
function alertName(alert: WeatherAlert, locale: Locale, t: Translate): string {
  return alert.event ? nwsEventName(alert.event, locale) : t(`calendar.alertKinds.${alert.kind!}`);
}

/** "Heavy snow in Boston", for a notification's title. */
export function alertTitle(alert: WeatherAlert, locale: Locale, t: Translate): string {
  return t("calendar.weatherIn", { kind: alertName(alert, locale, t), city: cityName(alert.city, locale) });
}

/** Why it matters on the road, in one sentence. */
export function alertReason(alert: WeatherAlert, t: Translate): string {
  return t(`calendar.alertReasons.${alert.reason}`);
}

/**
 * A day's weather alerts, each with where, how bad, whether it is official, and why it matters for getting
 * there and getting around. Severe ones in red, the rest in amber.
 */
export function WeatherAlertList({ alerts, className }: { alerts: WeatherAlert[]; className?: string }) {
  const { locale, t } = useI18n();
  return (
    <section aria-label={t("calendar.weatherOnDay")} data-weather-alerts className={cn("grid gap-1.5", className)}>
      {alerts.map((a) => {
        const severe = a.level === "severe";
        const Icon = a.event ? ShieldAlert : AlertTriangle;
        return (
          <div
            key={a.key}
            data-alert={a.level}
            className={cn(
              "flex items-start gap-2.5 rounded-2xl p-3 ring-1 ring-inset",
              severe ? "bg-rose-500/10 ring-rose-400/40" : "bg-gold-400/10 ring-gold-400/40",
            )}
          >
            <span
              className={cn(
                "grid size-7 shrink-0 place-items-center rounded-full",
                severe ? "bg-rose-500 text-snow" : "bg-gold-400 text-night",
              )}
            >
              <Icon aria-hidden className="size-4" />
            </span>
            <div className="grid min-w-0 flex-1 gap-0.5">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold">
                {alertTitle(a, locale, t)}
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] leading-none font-semibold",
                    severe ? "bg-rose-500/15 text-rose-300" : "bg-gold-400/15 text-gold-400",
                  )}
                >
                  {t(`calendar.alertLevels.${a.level}`)}
                </span>
              </p>
              {a.event && <p className="text-xs text-white/55">{t("calendar.official")}</p>}
              <p className="text-sm text-white/75">{alertReason(a, t)}</p>
            </div>
          </div>
        );
      })}
    </section>
  );
}
