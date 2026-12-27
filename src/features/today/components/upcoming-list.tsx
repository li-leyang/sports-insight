"use client";

import { useI18n } from "@/i18n/client";
import { formatDay } from "@/lib/format";
import { CalendarItemRow } from "@/features/calendar/components/calendar-item-row";
import type { CalendarItem } from "@/features/calendar/model";

export function UpcomingList({ items }: { items: CalendarItem[] }) {
  const { locale, t } = useI18n();
  if (!items.length) return <p className="py-6 text-center text-white/45">{t("calendar.nothingThisDay")}</p>;
  return (
    <ul className="grid grid-cols-1 gap-1">
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-2">
          <span className="grid w-14 shrink-0 text-xs leading-tight font-medium text-white/50">
            <span>{formatDay(item.day, locale, { weekday: undefined })}</span>
            <span className="text-white/35">
              {formatDay(item.day, locale, { weekday: "short", month: undefined, day: undefined })}
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <CalendarItemRow item={item} />
          </div>
        </li>
      ))}
    </ul>
  );
}
