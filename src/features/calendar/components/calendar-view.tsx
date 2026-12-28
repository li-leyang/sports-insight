"use client";

import { AlertTriangle, Check, ChevronLeft, ChevronRight, House, MapPin, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { gameTimeZone } from "@/features/games/time";
import { setCalendarTeams, setHolidays } from "@/features/profile/actions";
import { formatTemp, type TempUnit } from "@/features/weather/components/forecast-strip";
import { WeatherIcon } from "@/features/weather/components/weather-icon";
import { useI18n } from "@/i18n/client";
import { intlLocale, type Locale } from "@/i18n/config";
import { cityName, teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { formatBeijingTime, formatDay, formatGameTime } from "@/lib/format";
import type { Game, Team } from "@/lib/nba/types";
import type { DayForecast } from "@/lib/open-meteo/types";
import { addMyGame, removeMyGame } from "../actions";
import type { StayWeather } from "../api";
import type { HolidayRegion } from "../holidays";
import { holidayStyle, kindStyle } from "../kinds";
import { dayIn, eachDay, groupByDay, monthGrid, shiftMonth, type CalendarItem } from "../model";
import { workDays, type Stay } from "../stays";
import { CalendarItemRow } from "./calendar-item-row";
import { EventForm } from "./event-form";
import { StayCard } from "./stay-card";
import { TeamSchedulePicker } from "./team-schedule-picker";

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
  teamGame: 1,
  travel: 2,
  season: 3,
  key: 3,
  holiday: 4,
  interview: 5,
  personal: 6,
};

/** How long the day card takes to fade in and out, in ms; in step with its `duration-*` class. */
const FADE_MS = 200;

/**
 * Full-size month calendar with big game cards, and smaller ones for the games of the teams she follows. A
 * day's details show in a card beside it on hover (a click holds it open), fading in and out, and in a sheet
 * on touch screens.
 */
export function CalendarView({
  items,
  month,
  today,
  stays,
  weather,
  unit,
  holidays,
  teams,
  followed,
}: {
  items: CalendarItem[];
  month: string;
  today: string;
  stays: Stay[];
  weather: Record<string, StayWeather>;
  unit: TempUnit;
  /** Which countries' holidays she shows. Both are always loaded, so toggling is instant. */
  holidays: Record<HolidayRegion, boolean>;
  teams: Team[];
  /** Teams whose whole schedules she shows, by ESPN id. */
  followed: string[];
}) {
  const { locale, t } = useI18n();
  const [removed, remove] = useOptimistic(new Set<string>(), (current, id: string) => new Set(current).add(id));
  const [shown, setShown] = useOptimistic(holidays, (current, [region, on]: [HolidayRegion, boolean]) => ({
    ...current,
    [region]: on,
  }));
  const [following, setFollowing] = useOptimistic(followed, (_, next: string[]) => next);
  const [adding, add] = useOptimistic(new Set<string>(), (current, id: string) => new Set(current).add(id));
  const [, startTransition] = useTransition();
  const visible = useMemo(
    () =>
      items.filter(
        (i) =>
          (i.kind !== "game" || !removed.has(i.game!.id)) &&
          (i.kind !== "teamGame" ||
            following.includes(i.game!.home.team.id) ||
            following.includes(i.game!.away.team.id)) &&
          (!i.holiday || shown[i.holiday.region]),
      ),
    [items, removed, shown, following],
  );
  const byDay = useMemo(() => groupByDay(visible), [visible]);
  const alerts = useMemo(() => alertsByDay(stays, weather), [stays, weather]);
  const working = useMemo(
    () =>
      workDays(
        stays,
        visible.flatMap((i) => (i.travel ? [i.travel] : [])),
      ),
    [stays, visible],
  );
  const homeGames = useMemo(
    () => new Set(stays.filter((s) => s.atHome).flatMap((s) => s.games.map((g) => g.id))),
    [stays],
  );
  const forecastFor = useMemo(() => {
    const byStay = new Map<string, Map<string, DayForecast>>();
    const stayOfGame = new Map<string, string>();
    for (const stay of stays) {
      const w = weather[stay.id];
      if (w?.status === "ok") byStay.set(stay.id, new Map(w.days.map((d) => [d.date, d])));
      for (const g of stay.games) stayOfGame.set(g.id, stay.id);
    }
    /** The forecast where she is that day: at the game, or where a travel day takes her. */
    return (item: CalendarItem): DayForecast | undefined => {
      const stayId = item.game
        ? stayOfGame.get(item.game.id)
        : item.travel
          ? (item.travel.to ?? item.travel.from)?.id
          : undefined;
      return stayId ? byStay.get(stayId)?.get(item.day) : undefined;
    };
  }, [stays, weather]);
  // The day whose details are showing: in a card beside it with a mouse (on hover, or held open by a click),
  // in a sheet on a touch screen. `selected` stays the last one shown, the day new events default to.
  const [selected, setSelected] = useState(today.startsWith(month) ? today : `${month}-01`);
  const [shownDay, setShownDay] = useState<{ day: string; anchor: DOMRect; held: boolean; sheet: boolean }>();
  const [editing, setEditing] = useState<CalendarItem | "new" | null>(null);
  const close = useCallback(() => setEditing(null), []);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pointer = useRef<string>("mouse");
  const popover = useRef<HTMLDivElement>(null);
  const show = (day: string, cell: HTMLElement, held: boolean) => {
    clearTimeout(hoverTimer.current);
    setSelected(day);
    setShownDay({ day, anchor: cell.getBoundingClientRect(), held, sheet: pointer.current === "touch" });
  };
  // A hovered card waits a moment before opening and closing, so passing over days doesn't flash them.
  const hoverIn = (day: string, cell: HTMLElement) => {
    clearTimeout(hoverTimer.current);
    if (shownDay?.held) return;
    hoverTimer.current = setTimeout(() => show(day, cell, false), shownDay ? 60 : 180);
  };
  const hoverOut = () => {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setShownDay((d) => (d?.held ? d : undefined)), 160);
  };
  const keepOpen = () => clearTimeout(hoverTimer.current);
  const hide = useCallback(() => setShownDay(undefined), []);
  const cardOpen = Boolean(shownDay && !shownDay.sheet);
  // The card stays on screen while it fades out, showing the day it last showed.
  const [card, setCard] = useState(shownDay);
  if (cardOpen && card !== shownDay) setCard(shownDay);
  useEffect(() => {
    if (cardOpen) return;
    const timer = setTimeout(() => setCard(undefined), FADE_MS);
    return () => clearTimeout(timer);
  }, [cardOpen]);

  // A held card closes on a click elsewhere or Escape.
  useEffect(() => {
    if (!cardOpen) return;
    const outside = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      if (popover.current?.contains(target) || target.closest("[data-day]") || target.closest("dialog")) return;
      hide();
    };
    const escape = (e: KeyboardEvent) => e.key === "Escape" && hide();
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    // The card follows its day when the page scrolls or resizes.
    const follow = () =>
      setShownDay((d) => {
        const cell = d && document.querySelector(`[data-day="${d.day}"]`);
        return d && cell ? { ...d, anchor: cell.getBoundingClientRect() } : d;
      });
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", follow);
      window.removeEventListener("resize", follow);
    };
  }, [cardOpen, hide]);
  useEffect(() => () => clearTimeout(hoverTimer.current), []);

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
  const href = (mm: string) => `${localePath(locale, "/calendar")}?month=${mm}`;
  const hasGames = visible.some((i) => i.kind === "game");

  const onRemove = (item: CalendarItem) =>
    startTransition(async () => {
      remove(item.game!.id);
      await removeMyGame(item.game!.id);
    });
  const onAdd = (item: CalendarItem) =>
    startTransition(async () => {
      add(item.game!.id);
      const game = item.game!;
      await addMyGame(game.id, following.includes(game.home.team.id) ? game.home.team.id : game.away.team.id);
    });
  const saveTeams = (next: string[]) =>
    startTransition(async () => {
      setFollowing(next);
      await setCalendarTeams(next);
    });
  const onToggleTeam = (teamId: string) =>
    saveTeams(following.includes(teamId) ? following.filter((id) => id !== teamId) : [...following, teamId]);
  const onToggleHolidays = (region: HolidayRegion) =>
    startTransition(async () => {
      const on = !shown[region];
      setShown([region, on]);
      await setHolidays(region, on);
    });

  /**
   * A day's games, events and stays, with "Add" for a new event on it: beside the title in the card, at the
   * bottom of the sheet (which has the title in its own header).
   */
  const dayDetails = (day: string, inSheet = false) => {
    const list = byDay.get(day) ?? [];
    const dayStays = stays.filter(
      (st) => st.weatherFrom <= day && st.weatherTo >= day && !st.games.every((g) => removed.has(g.id)),
    );
    const add = (size: "sm" | "md") => (
      <Button
        size={size}
        variant="secondary"
        onClick={() => {
          setSelected(day);
          setEditing("new");
        }}
      >
        <Plus className="size-4" /> {t("common.add")}
      </Button>
    );
    return (
      <div className="grid gap-3">
        {!inSheet && (
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{formatDay(day, locale, { weekday: "long" })}</h2>
            {add("sm")}
          </div>
        )}
        {list.length ? (
          <ul className="grid grid-cols-1 gap-1">
            {list.map((item) => (
              <li key={item.key}>
                <CalendarItemRow
                  item={item}
                  forecast={forecastFor(item)}
                  unit={unit}
                  onEdit={setEditing}
                  onRemove={onRemove}
                  onAdd={adding.has(item.game?.id ?? "") ? undefined : onAdd}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-4 text-center text-white/45">{t("calendar.nothingThisDay")}</p>
        )}
        {dayStays.map((stay) => (
          <StayCard key={stay.id} stay={stay} weather={weather[stay.id]} unit={unit} selectedDay={day} />
        ))}
        {inSheet && add("md")}
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 gap-6">
      <Card className="p-2 sm:p-5 lg:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-1 sm:mb-4">
          <div className="flex items-center gap-1 sm:gap-2">
            <Link
              href={href(shiftMonth(month, -1))}
              aria-label={t("calendar.prevMonth")}
              className="grid size-11 place-items-center rounded-full hover:bg-white/10"
            >
              <ChevronLeft className="size-5" />
            </Link>
            <h2 className="min-w-[9.5rem] text-center text-xl font-bold sm:text-2xl">{monthLabel}</h2>
            <Link
              href={href(shiftMonth(month, 1))}
              aria-label={t("calendar.nextMonth")}
              className="grid size-11 place-items-center rounded-full hover:bg-white/10"
            >
              <ChevronRight className="size-5" />
            </Link>
            {!today.startsWith(month) && (
              <Link
                href={href(today.slice(0, 7))}
                className="ml-1 rounded-full bg-white/[0.06] px-3 py-1.5 text-sm font-medium text-court-300 hover:bg-white/10"
              >
                {t("calendar.today")}
              </Link>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <TeamSchedulePicker
              teams={teams}
              followed={following}
              onToggle={onToggleTeam}
              onClear={() => saveTeams([])}
            />
            <fieldset className="contents">
              <legend className="sr-only">{t("calendar.holidays")}</legend>
              {(["cn", "us"] as const).map((region) => (
                <label
                  key={region}
                  className={cn(
                    "relative flex h-9 cursor-pointer items-center gap-2 rounded-full px-3 text-sm font-medium transition select-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-court-400",
                    shown[region] ? holidayStyle[region].chip : "bg-white/[0.05] text-white/55 hover:text-white",
                  )}
                >
                  {/* The real checkbox is the visible box, so clicks and focus land on it directly. */}
                  <span className="relative grid size-4 shrink-0 place-items-center">
                    <input
                      type="checkbox"
                      className="peer size-4 cursor-pointer appearance-none rounded border border-white/30 outline-none checked:border-current checked:bg-current"
                      checked={shown[region]}
                      onChange={() => onToggleHolidays(region)}
                    />
                    <Check
                      aria-hidden
                      strokeWidth={3}
                      className="pointer-events-none absolute hidden size-3 text-night peer-checked:block"
                    />
                  </span>
                  {t(`calendar.holidayRegions.${region}`)}
                </label>
              ))}
            </fieldset>
          </div>
        </div>

        <div className="grid grid-cols-7 text-center text-xs font-medium text-white/40 sm:text-sm">
          {weekdays.map((d, i) => (
            <div key={i} className="truncate py-2">
              {d}
            </div>
          ))}
        </div>
        <div className="grid gap-1 sm:gap-1.5">
          {monthGrid(month).map((week, wi) => (
            <div key={wi} className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {week.map((day, di) => {
                if (!day) return <div key={di} />;
                const list = [...(byDay.get(day) ?? [])].sort((a, b) => blockOrder[a.kind] - blockOrder[b.kind]);
                const games = list.filter((i) => i.kind === "game");
                const others = list.filter((i) => i.kind !== "game");
                const room = Math.max(0, 3 - games.length);
                const isSelected = day === shownDay?.day;
                const isToday = day === today;
                const isWorkDay = games.length > 0 || working.has(day);
                const alert = alerts.get(day);
                return (
                  <button
                    key={day}
                    type="button"
                    data-day={day}
                    onPointerDown={(e) => (pointer.current = e.pointerType)}
                    onPointerEnter={(e) => e.pointerType === "mouse" && hoverIn(day, e.currentTarget)}
                    onPointerLeave={(e) => e.pointerType === "mouse" && hoverOut()}
                    onFocus={(e) => e.currentTarget.matches(":focus-visible") && show(day, e.currentTarget, false)}
                    onClick={(e) =>
                      shownDay?.held && shownDay.day === day ? hide() : show(day, e.currentTarget, true)
                    }
                    aria-expanded={shownDay?.day === day}
                    aria-pressed={isSelected}
                    data-work-day={isWorkDay || undefined}
                    aria-label={dayLabel(day, list, alert, locale, t)}
                    className={cn(
                      "relative flex min-h-[5.5rem] min-w-0 flex-col gap-1 rounded-xl p-1 text-left align-top transition sm:min-h-[7.5rem] sm:rounded-2xl sm:p-1.5 lg:min-h-[9rem]",
                      // The whole trip, game days, travel days and days on the road, stands out from the rest
                      // of the month. The color is cool so the orange game cards stand out from it in turn.
                      isWorkDay
                        ? "bg-trip ring-1 ring-trip-edge ring-inset hover:brightness-110"
                        : "bg-white/[0.03] hover:bg-white/8",
                      // Picking a day rings it; a trip day keeps its color.
                      isSelected && (isWorkDay ? "ring-2 ring-white" : "bg-white/12 ring-2 ring-white/80"),
                    )}
                  >
                    <span className="flex items-center justify-between">
                      <span
                        className={cn(
                          "grid size-6 place-items-center rounded-full text-xs font-semibold tabular sm:size-7 sm:text-sm",
                          isToday && "bg-court-400 text-night",
                        )}
                      >
                        {Number(day.slice(8))}
                      </span>
                      {alert && (
                        <AlertTriangle
                          aria-hidden
                          className={cn("size-3.5 sm:size-4", alert === "severe" ? "text-rose-400" : "text-gold-400")}
                        />
                      )}
                    </span>
                    {games.map((item) => (
                      <GameCard
                        key={item.key}
                        game={item.game!}
                        atHome={homeGames.has(item.game!.id)}
                        forecast={forecastFor(item)}
                        unit={unit}
                        locale={locale}
                      />
                    ))}
                    {others
                      .slice(0, room)
                      .map((item) =>
                        item.kind === "teamGame" ? (
                          <TeamGameChip key={item.key} game={item.game!} locale={locale} />
                        ) : (
                          <Block
                            key={item.key}
                            item={item}
                            forecast={forecastFor(item)}
                            unit={unit}
                            locale={locale}
                            t={t}
                          />
                        ),
                      )}
                    {others.length > room && (
                      <span className="px-1 text-[10px] leading-none text-white/50 sm:text-xs">
                        +{others.length - room}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 px-1 text-xs text-white/50">
          {(
            [
              "game",
              ...(following.length ? (["teamGame"] as const) : []),
              "travel",
              "key",
              "interview",
              "personal",
            ] as const
          ).map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", kindStyle[k].dot)} />
              {t(`calendar.types.${k}`)}
            </li>
          ))}
          {(["cn", "us"] as const).map((r) => (
            <li key={r} className="flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", holidayStyle[r].dot)} />
              {t(`calendar.holidayRegions.${r}`)}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <span className="size-3 rounded-[4px] bg-trip ring-1 ring-trip-edge" />
            {t("calendar.workDay")}
          </li>
          <li className="flex items-center gap-1.5">
            <House className="size-3.5 text-court-300" />
            {t("calendar.homeGame")}
          </li>
          <li className="flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 text-rose-400" />
            {t("calendar.alertsLabel")}
          </li>
        </ul>
        {!hasGames && <p className="mt-3 px-1 text-sm text-white/50">{t("calendar.emptyMonth")}</p>}
      </Card>

      {card && !card.sheet && (
        <div
          ref={popover}
          role="dialog"
          aria-label={formatDay(card.day, locale, { weekday: "long" })}
          aria-hidden={!cardOpen || undefined}
          inert={!cardOpen}
          onPointerEnter={keepOpen}
          onPointerLeave={hoverOut}
          style={popoverPlace(card.anchor)}
          className={cn(
            // Fades and rises in, glides from day to day, and fades out.
            "fixed z-40 w-[26rem] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-2xl bg-ink-900 p-4 shadow-[var(--shadow-glow)] ring-1 ring-white/15",
            "transition-[opacity,translate,left,top,bottom] duration-200 ease-out motion-reduce:transition-none starting:translate-y-1 starting:opacity-0",
            cardOpen ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-1 opacity-0",
          )}
        >
          {/* A new day's details fade in over the last one's. */}
          <div
            key={card.day}
            className="transition-opacity duration-200 ease-out motion-reduce:transition-none starting:opacity-0"
          >
            {dayDetails(card.day)}
          </div>
        </div>
      )}
      <Dialog
        open={Boolean(shownDay?.sheet) && editing === null}
        onClose={hide}
        title={shownDay ? formatDay(shownDay.day, locale, { weekday: "long" }) : ""}
      >
        {shownDay && dayDetails(shownDay.day, true)}
      </Dialog>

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
 * The big card for a game day: both teams' logos, the local tip-off time and the city. Phones only have room
 * for the two logos; the day's details (on hover, or a tap) have everything else.
 */
function GameCard({
  game,
  atHome,
  forecast,
  unit,
  locale,
}: {
  game: Game;
  atHome: boolean;
  forecast?: DayForecast;
  unit: TempUnit;
  locale: Locale;
}) {
  const { away, home } = game;
  const when = formatGameTime(game.date, locale, gameTimeZone(game));
  const city = game.venue?.city && cityName(game.venue.city, locale);
  const PlaceIcon = atHome ? House : MapPin;
  const line = "hidden min-w-0 items-center gap-0.5 text-[11px] leading-tight sm:flex lg:text-xs";
  return (
    <span
      aria-hidden
      className="flex min-w-0 flex-col gap-1 rounded-lg bg-[color-mix(in_oklab,var(--color-court-500)_24%,var(--color-ink-900))] p-1 shadow-sm ring-1 ring-court-400/55 sm:rounded-xl sm:p-1.5 lg:p-2"
    >
      <span className="flex items-center justify-center gap-0.5 sm:justify-start sm:gap-1">
        <Image src={away.team.logo} alt="" width={28} height={28} className="size-4 sm:size-6 lg:size-7" />
        <span className="hidden text-[11px] text-white/50 sm:inline">@</span>
        <Image src={home.team.logo} alt="" width={28} height={28} className="size-4 sm:size-6 lg:size-7" />
        <span className="ml-0.5 hidden min-w-0 truncate text-xs font-bold lg:inline">
          {locale === "zh" ? teamName(home.team, locale, true) : home.team.abbreviation}
        </span>
      </span>
      <span className="hidden truncate text-[11px] leading-tight font-semibold text-court-300 sm:block lg:text-xs">
        {game.state === "post" ? `${away.score}-${home.score}` : when.time}
      </span>
      {game.state !== "post" && (
        <span
          title={formatBeijingTime(game.date, locale)}
          className="hidden truncate text-[11px] leading-tight text-white/60 lg:block lg:text-xs"
        >
          {formatBeijingTime(game.date, locale, true)}
        </span>
      )}
      {city && (
        <span className={cn(line, "text-white/60")}>
          <PlaceIcon className="size-3 shrink-0" />
          <span className="truncate">{city}</span>
        </span>
      )}
      {forecast && (
        <>
          <span className={cn(line, "border-t border-white/10 pt-1 font-semibold text-white/80 tabular")}>
            <WeatherIcon condition={forecast.condition} className="size-3.5 shrink-0" />
            <span className="truncate">
              {formatTemp(forecast.maxC, unit)}
              <span className="font-normal text-white/45">/{formatTemp(forecast.minC, unit)}</span>
            </span>
          </span>
          {/* Phones: just the weather icon under the logos. */}
          <WeatherIcon condition={forecast.condition} className="mx-auto size-3.5 sm:hidden" />
        </>
      )}
    </span>
  );
}

/**
 * A game of a team she follows: smaller and quieter than her own, both logos and, with room, the tip-off time
 * or the score.
 */
function TeamGameChip({ game, locale }: { game: Game; locale: Locale }) {
  const when =
    game.state === "post"
      ? `${game.away.score}-${game.home.score}`
      : formatGameTime(game.date, locale, gameTimeZone(game)).time;
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-4 min-w-0 items-center justify-center gap-0.5 rounded-md px-1 text-[10px] leading-none font-semibold sm:h-5 sm:justify-start sm:gap-1 sm:text-[11px] lg:text-xs",
        kindStyle.teamGame.chip,
      )}
    >
      <Image src={game.away.team.logo} alt="" width={16} height={16} className="size-3 shrink-0 sm:size-3.5" />
      <Image src={game.home.team.logo} alt="" width={16} height={16} className="size-3 shrink-0 sm:size-3.5" />
      <span className="hidden min-w-0 flex-1 truncate tabular sm:inline">{when}</span>
    </span>
  );
}

/**
 * Anything else in a day cell: travel days, key dates, holidays and her events. Phone cells are too narrow for
 * words, so phones show only an icon.
 */
function Block({
  item,
  forecast,
  unit,
  locale,
  t,
}: {
  item: CalendarItem;
  /** Weather where a travel day takes her. */
  forecast?: DayForecast;
  unit: TempUnit;
  locale: Locale;
  t: Translate;
}) {
  const style = item.holiday ? { ...kindStyle.holiday, ...holidayStyle[item.holiday.region] } : kindStyle[item.kind];
  const Icon = style.icon;
  let label = "";
  if (item.travel) label = cityName((item.travel.to ?? item.travel.from!).place.city, locale);
  else if (item.keyDate) label = item.keyDate[locale === "zh" ? "zhShort" : "enShort"];
  else if (item.holiday) label = item.holiday[locale];
  else if (item.event) label = item.event.title;
  else if (item.season) label = t(`calendar.season.${item.season.milestone}`);
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-4 min-w-0 items-center justify-center gap-1 rounded-md px-1 text-[10px] leading-none font-semibold sm:h-5 sm:justify-start sm:text-[11px] lg:text-xs",
        style.chip,
      )}
    >
      <Icon className="size-2.5 shrink-0 sm:size-3" />
      <span className="hidden min-w-0 flex-1 truncate sm:inline">{label}</span>
      {forecast && (
        <span className="hidden shrink-0 items-center gap-0.5 font-medium tabular lg:flex">
          <WeatherIcon condition={forecast.condition} className="size-3" />
          {formatTemp(forecast.maxC, unit)}
        </span>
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
  const games = items.filter((i) => i.kind === "game").length;
  if (games) parts.push(games === 1 ? t("calendar.oneGame") : t("calendar.stayGames", { n: games }));
  const teamGames = items.filter((i) => i.kind === "teamGame").length;
  if (teamGames)
    parts.push(teamGames === 1 ? t("calendar.oneTeamGame") : t("calendar.teamGamesCount", { n: teamGames }));
  if (items.some((i) => i.travel)) parts.push(t("calendar.types.travel"));
  if (items.some((i) => i.keyDate || i.season)) parts.push(t("calendar.types.key"));
  for (const h of items.filter((i) => i.holiday)) parts.push(h.holiday![locale]);
  if (alert) parts.push(t("calendar.alertsLabel"));
  return parts.join(", ");
}

/** Where a day's card goes: beside the day, on whichever side has room, kept within the window. */
function popoverPlace(anchor: DOMRect): React.CSSProperties {
  const width = Math.min(416, window.innerWidth - 16);
  const gap = 8;
  const right = anchor.right + gap + width <= window.innerWidth - 8;
  const left = right ? anchor.right + gap : Math.max(8, anchor.left - gap - width);
  // Lined up with the day's top, or, for a day low on the screen, with its bottom, growing upward.
  if (anchor.top < window.innerHeight / 2) {
    const top = Math.max(8, anchor.top);
    return { left, top, maxHeight: window.innerHeight - top - 8 };
  }
  const bottom = Math.max(8, window.innerHeight - anchor.bottom);
  return { left, bottom, maxHeight: window.innerHeight - bottom - 8 };
}
