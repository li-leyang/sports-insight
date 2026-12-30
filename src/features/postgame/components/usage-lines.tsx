"use client";

import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { POSTGAME_LIMITS, type PostgameQuota, type RunKind } from "../quota";

/**
 * What she has used and has left of one kind of run, this hour and today, in plain words: "本小时还能生成 28 次（已用
 * 2 次）" and the same for today.
 */
export function UsageLines({ kind, quota, className }: { kind: RunKind; quota?: PostgameQuota; className?: string }) {
  const { t } = useI18n();
  if (!quota) return null;
  const limits = POSTGAME_LIMITS[kind];
  const line = (when: "hour" | "day", left: number, max: number) =>
    t(`postgame.usage.${kind}.${when}`, { left, used: Math.max(0, max - left) });
  return (
    <p className={cn("grid gap-0.5 text-sm text-white/55", className)}>
      <span className={cn(quota.hourLeft === 0 && "text-amber-300")}>
        {line("hour", quota.hourLeft, limits.perHour)}
      </span>
      <span className={cn(quota.dayLeft === 0 && "text-amber-300")}>{line("day", quota.dayLeft, limits.perDay)}</span>
    </p>
  );
}
