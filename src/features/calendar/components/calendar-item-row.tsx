"use client";

import { MapPin } from "lucide-react";
import Image from "next/image";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { formatGameTime } from "@/lib/format";
import { cityName, gameNote, teamName } from "@/i18n/names";
import { gameTimeZone } from "@/features/games/time";
import { kindStyle } from "../kinds";
import type { CalendarItem } from "../model";

function formatClock(hhmm: string, locale: "en" | "zh"): string {
  const [h, m] = hhmm.split(":").map(Number);
  return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2000, 0, 1, h, m)));
}

/** One line in a day's agenda. Tapping an editable event calls `onEdit`. */
export function CalendarItemRow({ item, onEdit }: { item: CalendarItem; onEdit?: (item: CalendarItem) => void }) {
  const { locale, t } = useI18n();
  const style = kindStyle[item.kind];
  const Icon = style.icon;

  let title: string;
  let detail: string | undefined;
  let logos: string[] = [];
  if (item.game) {
    const g = item.game;
    title = `${teamName(g.away.team, locale, true)} @ ${teamName(g.home.team, locale, true)}`;
    detail = [
      g.state === "post"
        ? `${t("today.final")} · ${g.away.score}-${g.home.score}`
        : formatGameTime(g.date, locale, gameTimeZone(g)).time,
      g.neutralSite && t("games.neutral"),
      g.venue?.city && cityName(g.venue.city, locale),
      g.note && gameNote(g.note, locale),
    ]
      .filter(Boolean)
      .join(" · ");
    logos = [g.away.team.logo, g.home.team.logo];
  } else if (item.event) {
    title = item.event.title;
    detail = [
      item.event.startTime ? formatClock(item.event.startTime, locale) : t("calendar.allDay"),
      item.event.location,
    ]
      .filter(Boolean)
      .join(" · ");
  } else {
    title = item.season ? t(`calendar.season.${item.season.milestone}`) : "";
    detail = t("calendar.types.key");
  }

  const content = (
    <>
      <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl", style.chip)}>
        {logos.length ? (
          <span className="flex -space-x-2">
            {logos.map((src) => (
              <Image key={src} src={src} alt="" width={22} height={22} unoptimized />
            ))}
          </span>
        ) : (
          <Icon className="size-5" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        {detail && (
          <span className="flex items-center gap-1 truncate text-sm text-white/55">
            {item.event?.location && <MapPin className="size-3.5 shrink-0" />}
            {detail}
          </span>
        )}
      </span>
      <span className={cn("hidden shrink-0 rounded-full px-2.5 py-1 text-xs font-medium sm:block", style.chip)}>
        {item.kind === "season" ? t("calendar.types.key") : t(`calendar.types.${item.kind}`)}
      </span>
    </>
  );

  const className = "flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition";
  return item.event && onEdit ? (
    <button type="button" onClick={() => onEdit(item)} className={cn(className, "hover:bg-white/6")}>
      {content}
    </button>
  ) : (
    <div className={className}>{content}</div>
  );
}
