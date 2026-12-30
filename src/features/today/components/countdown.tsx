"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";

function parts(ms: number) {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  return { d: Math.floor(minutes / 1440), h: Math.floor((minutes % 1440) / 60), m: minutes % 60 };
}

/**
 * "Starts in 1d 4h 12m", ticking every 30 seconds. The clock is read while rendering, on the server too, so the
 * line is there, at its width, from the first paint (the server's minute can differ from the browser's, which
 * the hydration allows).
 */
export function Countdown({ iso }: { iso: string }) {
  const { t } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  const ms = Date.parse(iso) - now;
  if (ms <= 0)
    return (
      <span suppressHydrationWarning className="font-semibold text-mint-400">
        {t("today.live")}
      </span>
    );
  const { d, h, m } = parts(ms);
  const time = [
    d && t("countdown.days", { n: d }),
    (d || h) && t("countdown.hours", { n: h }),
    t("countdown.minutes", { n: m }),
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <span suppressHydrationWarning className="tabular">
      {t("today.startsIn", { time })}
    </span>
  );
}
