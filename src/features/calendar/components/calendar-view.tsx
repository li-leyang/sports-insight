"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/client";
import { intlLocale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/format";
import { kindStyle } from "../kinds";
import { groupByDay, monthGrid, shiftMonth, type CalendarItem } from "../model";
import { CalendarItemRow } from "./calendar-item-row";
import { EventForm } from "./event-form";

export function CalendarView({ items, month, today }: { items: CalendarItem[]; month: string; today: string }) {
  const { locale, t } = useI18n();
  const byDay = useMemo(() => groupByDay(items), [items]);
  const [selected, setSelected] = useState(today.startsWith(month) ? today : `${month}-01`);
  const [editing, setEditing] = useState<CalendarItem | "new" | null>(null);
  const close = useCallback(() => setEditing(null), []);

  const [y, m] = month.split("-").map(Number);
  const monthLabel = new Intl.DateTimeFormat(intlLocale[locale], {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(intlLocale[locale], { weekday: "narrow", timeZone: "UTC" }).format(
      new Date(Date.UTC(2023, 0, 1 + i)),
    ),
  );
  const dayItems = byDay.get(selected) ?? [];
  const href = (mm: string) => `${localePath(locale, "/calendar")}?month=${mm}`;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr] lg:items-start">
      <Card className="p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <Link
            href={href(shiftMonth(month, -1))}
            aria-label={t("calendar.prevMonth")}
            className="grid size-11 place-items-center rounded-full hover:bg-white/10"
          >
            <ChevronLeft className="size-5" />
          </Link>
          <div className="text-center">
            <h2 className="text-xl font-bold">{monthLabel}</h2>
            {!today.startsWith(month) && (
              <Link href={href(today.slice(0, 7))} className="text-sm text-court-300 hover:underline">
                {t("calendar.today")}
              </Link>
            )}
          </div>
          <Link
            href={href(shiftMonth(month, 1))}
            aria-label={t("calendar.nextMonth")}
            className="grid size-11 place-items-center rounded-full hover:bg-white/10"
          >
            <ChevronRight className="size-5" />
          </Link>
        </div>

        <div className="grid grid-cols-7 text-center text-xs font-medium text-white/40">
          {weekdays.map((d, i) => (
            <div key={i} className="py-2">
              {d}
            </div>
          ))}
        </div>
        <div className="grid gap-1">
          {monthGrid(month).map((week, wi) => (
            <div key={wi} className="grid grid-cols-7 gap-1">
              {week.map((day, di) => {
                if (!day) return <div key={di} />;
                const list = byDay.get(day) ?? [];
                const kinds = [...new Set(list.map((i) => i.kind))].slice(0, 3);
                const isSelected = day === selected;
                const isToday = day === today;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelected(day)}
                    aria-pressed={isSelected}
                    aria-label={formatDay(day, locale, { year: "numeric" })}
                    className={cn(
                      "flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl text-sm font-medium transition sm:text-base",
                      isSelected ? "bg-white text-ink-950" : "hover:bg-white/8",
                      !isSelected && isToday && "ring-2 ring-court-400 ring-inset",
                    )}
                  >
                    <span className="tabular">{Number(day.slice(8))}</span>
                    <span className="flex h-1.5 gap-0.5">
                      {kinds.map((k) => (
                        <span key={k} className={cn("size-1.5 rounded-full", kindStyle[k].dot)} />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-xs text-white/50">
          {(["game", "travel", "interview", "key", "personal"] as const).map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", kindStyle[k].dot)} />
              {t(`calendar.types.${k}`)}
            </li>
          ))}
        </ul>
      </Card>

      <Card className="p-4 sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-3 px-1">
          <h2 className="text-lg font-semibold">{formatDay(selected, locale, { weekday: "long" })}</h2>
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="size-4" /> {t("common.add")}
          </Button>
        </div>
        {dayItems.length ? (
          <ul className="grid gap-1">
            {dayItems.map((item) => (
              <li key={item.key}>
                <CalendarItemRow item={item} onEdit={setEditing} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-1 py-8 text-center text-white/45">{t("calendar.nothingThisDay")}</p>
        )}
      </Card>

      <Dialog
        open={editing !== null}
        onClose={close}
        title={editing === "new" ? t("calendar.addEvent") : t("calendar.editEvent")}
      >
        <EventForm
          event={editing && editing !== "new" ? editing.event : undefined}
          defaultDay={selected}
          onDone={close}
        />
      </Dialog>
    </div>
  );
}
