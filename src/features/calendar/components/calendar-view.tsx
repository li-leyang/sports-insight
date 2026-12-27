"use client";

import { AlertTriangle, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useOptimistic, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import type { TempUnit } from "@/features/weather/components/forecast-strip";
import { useI18n } from "@/i18n/client";
import { intlLocale, type Locale } from "@/i18n/config";
import { cityName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/format";
import { removeMyGame } from "../actions";
import type { StayWeather } from "../api";
import { kindStyle } from "../kinds";
import { dayIn, eachDay, groupByDay, monthGrid, shiftMonth, type CalendarItem } from "../model";
import type { Stay } from "../stays";
import { CalendarItemRow } from "./calendar-item-row";
import { EventForm } from "./event-form";
import { StayCard } from "./stay-card";

type AlertLevel = "severe" | "warning";

/** Worst alert on each day, from the forecast and from official warnings, over every stay's weather window. */
function alertsByDay(stays: Stay[], weather: Record<string, StayWeather>): Map<string, AlertLevel> {
  const map = new Map<string, AlertLevel>();
  const mark = (day: string, level: AlertLevel) => {
    if (map.get(day) !== "severe") map.set(day, level);
  };
  for (const stay of stays) {
    const w = weather[stay.id];
    if (w?.status !== "ok") continue;
    for (const a of w.alerts) mark(a.day, a.level);
    for (const a of w.official) {
      const from = dayIn(a.starts, stay.place.timeZone);
      const to = a.ends ? dayIn(a.ends, stay.place.timeZone) : stay.weatherTo;
      const first = from < stay.weatherFrom ? stay.weatherFrom : from;
      const last = to > stay.weatherTo ? stay.weatherTo : to;
      for (const day of eachDay(first, last)) mark(day, a.severity === "Moderate" ? "warning" : "severe");
    }
  }
  return map;
}

const blockOrder: Record<CalendarItem["kind"], number> = {
  game: 0,
  travel: 1,
  season: 2,
  key: 2,
  interview: 3,
  personal: 4,
};

export function CalendarView({
  items,
  month,
  today,
  stays,
  weather,
  unit,
}: {
  items: CalendarItem[];
  month: string;
  today: string;
  stays: Stay[];
  weather: Record<string, StayWeather>;
  unit: TempUnit;
}) {
  const { locale, t } = useI18n();
  const [removed, remove] = useOptimistic(new Set<string>(), (current, id: string) => new Set(current).add(id));
  const [, startTransition] = useTransition();
  const visible = useMemo(() => items.filter((i) => !i.game || !removed.has(i.game.id)), [items, removed]);
  const byDay = useMemo(() => groupByDay(visible), [visible]);
  const alerts = useMemo(() => alertsByDay(stays, weather), [stays, weather]);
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
    new Intl.DateTimeFormat(intlLocale[locale], { weekday: "short", timeZone: "UTC" }).format(
      new Date(Date.UTC(2023, 0, 1 + i)),
    ),
  );
  const dayItems = byDay.get(selected) ?? [];
  const dayStays = stays.filter(
    (s) => s.weatherFrom <= selected && s.weatherTo >= selected && !s.games.every((g) => removed.has(g.id)),
  );
  const href = (mm: string) => `${localePath(locale, "/calendar")}?month=${mm}`;
  const hasGames = visible.some((i) => i.kind === "game");

  const onRemove = (item: CalendarItem) =>
    startTransition(async () => {
      remove(item.game!.id);
      await removeMyGame(item.game!.id);
    });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
      <Card className="p-3 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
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
            <div key={i} className="truncate py-2">
              {d}
            </div>
          ))}
        </div>
        <div className="grid gap-1">
          {monthGrid(month).map((week, wi) => (
            <div key={wi} className="grid grid-cols-7 gap-1">
              {week.map((day, di) => {
                if (!day) return <div key={di} />;
                const list = [...(byDay.get(day) ?? [])].sort((a, b) => blockOrder[a.kind] - blockOrder[b.kind]);
                const isSelected = day === selected;
                const isToday = day === today;
                const alert = alerts.get(day);
                const shown = list.slice(0, 3);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelected(day)}
                    aria-pressed={isSelected}
                    aria-label={dayLabel(day, list, alert, locale, t)}
                    className={cn(
                      "relative flex min-h-[4.5rem] min-w-0 flex-col gap-0.5 rounded-xl p-1 text-left transition sm:min-h-[5.75rem] sm:rounded-2xl sm:p-1.5",
                      isSelected ? "bg-white/12 ring-2 ring-white/80" : "bg-white/[0.025] hover:bg-white/8",
                    )}
                  >
                    <span className="flex items-center justify-between">
                      <span
                        className={cn(
                          "grid size-6 place-items-center rounded-full text-xs font-semibold tabular sm:text-sm",
                          isToday && "bg-court-400 text-ink-950",
                        )}
                      >
                        {Number(day.slice(8))}
                      </span>
                      {alert && (
                        <AlertTriangle
                          aria-hidden
                          className={cn("size-3.5", alert === "severe" ? "text-rose-400" : "text-gold-400")}
                        />
                      )}
                    </span>
                    {shown.map((item) => (
                      <Block key={item.key} item={item} locale={locale} t={t} />
                    ))}
                    {list.length > shown.length && (
                      <span className="px-1 text-[10px] leading-none text-white/50">+{list.length - shown.length}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-white/50">
          {(["game", "travel", "key", "interview", "personal"] as const).map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", kindStyle[k].dot)} />
              {t(`calendar.types.${k}`)}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 text-rose-400" />
            {t("calendar.alertsLabel")}
          </li>
        </ul>
        {!hasGames && <p className="mt-3 text-sm text-white/50">{t("calendar.emptyMonth")}</p>}
      </Card>

      <Card className="grid grid-cols-1 gap-3 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3 px-1">
          <h2 className="text-lg font-semibold">{formatDay(selected, locale, { weekday: "long" })}</h2>
          <Button size="sm" variant="secondary" onClick={() => setEditing("new")}>
            <Plus className="size-4" /> {t("common.add")}
          </Button>
        </div>
        {dayItems.length ? (
          <ul className="grid grid-cols-1 gap-1">
            {dayItems.map((item) => (
              <li key={item.key}>
                <CalendarItemRow item={item} onEdit={setEditing} onRemove={onRemove} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-1 py-6 text-center text-white/45">{t("calendar.nothingThisDay")}</p>
        )}
        {dayStays.map((stay) => (
          <StayCard key={stay.id} stay={stay} weather={weather[stay.id]} unit={unit} selectedDay={selected} />
        ))}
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

/**
 * One item inside a day cell: who plays for games, where to for travel, the name of key dates. Phone cells
 * are too narrow for words, so phones show the home team for games and only an icon for everything else.
 */
function Block({ item, locale, t }: { item: CalendarItem; locale: Locale; t: Translate }) {
  const style = kindStyle[item.kind];
  const Icon = style.icon;
  let label = "";
  let phoneLabel: string | undefined;
  if (item.game) {
    const { away, home } = item.game;
    label = `${away.team.abbreviation}@${home.team.abbreviation}`;
    phoneLabel = home.team.abbreviation;
  } else if (item.travel) {
    label = cityName((item.travel.to ?? item.travel.from!).place.city, locale);
  } else if (item.keyDate) {
    label = item.keyDate[locale === "zh" ? "zhShort" : "enShort"];
  } else if (item.event) {
    label = item.event.title;
  } else if (item.season) {
    label = t(`calendar.season.${item.season.milestone}`);
  }
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-4 min-w-0 items-center gap-0.5 rounded-md px-1 text-[10px] leading-none font-semibold sm:h-[1.125rem] sm:text-[11px]",
        phoneLabel === undefined && "justify-center sm:justify-start",
        style.chip,
      )}
    >
      {phoneLabel === undefined ? (
        <>
          <Icon className="size-2.5 shrink-0 sm:size-3" />
          <span className="hidden truncate sm:inline">{label}</span>
        </>
      ) : (
        <>
          <span className="hidden truncate sm:inline">{label}</span>
          <span className="truncate sm:hidden">{phoneLabel}</span>
        </>
      )}
    </span>
  );
}

function dayLabel(
  day: string,
  items: CalendarItem[],
  alert: AlertLevel | undefined,
  locale: Locale,
  t: Translate,
): string {
  const parts = [formatDay(day, locale, { year: "numeric" })];
  const games = items.filter((i) => i.game).length;
  if (games) parts.push(games === 1 ? t("calendar.oneGame") : t("calendar.stayGames", { n: games }));
  if (items.some((i) => i.travel)) parts.push(t("calendar.types.travel"));
  if (items.some((i) => i.keyDate || i.season)) parts.push(t("calendar.types.key"));
  if (alert) parts.push(t("calendar.alertsLabel"));
  return parts.join(", ");
}
