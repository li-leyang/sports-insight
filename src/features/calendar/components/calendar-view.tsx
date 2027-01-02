"use client";

import {
  AlertTriangle,
  CalendarPlus,
  CalendarX2,
  Check,
  ChevronLeft,
  ChevronRight,
  House,
  Luggage,
  Pencil,
  Plane,
  PlaneTakeoff,
  Plus,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { setCalendarTeams, setHolidays } from "@/features/profile/actions";
import { deleteTripItem } from "@/features/trips/actions";
import { FlightForm } from "@/features/trips/components/trip-forms";
import type { Flight, Trip } from "@/features/trips/types";
import { useLiveScores } from "@/features/today/live-scores";
import type { ScoreRow } from "@/features/today/scoreboard";
import { formatTemp, type TempUnit } from "@/features/weather/components/forecast-strip";
import type { WeatherAlert } from "@/features/weather/alerts";
import { WeatherAlertList } from "@/features/weather/components/weather-alert-list";
import { WeatherIcon } from "@/features/weather/components/weather-icon";
import { useI18n } from "@/i18n/client";
import { intlLocale, type Locale } from "@/i18n/config";
import { cityName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/format";
import type { Game, Team } from "@/lib/nba/types";
import type { DayForecast } from "@/lib/open-meteo/types";
import type { EventType } from "@/lib/supabase/database.types";
import {
  addMyGame,
  deleteEvent,
  keepConflict,
  moveTravelDay,
  removeMyGame,
  resetTravelDay,
  resizeEvent,
  resizeTrip,
  saveTravelDay,
  setTripDates,
  splitTrip,
  unkeepConflict,
  type GuardedResult,
} from "../actions";
import type { StayWeather } from "../api";
import { conflictsByDay, findConflicts, newConflicts, type Conflict, type Resolution } from "../conflicts";
import { dayMarks, dayTile, destinationOf, gameView, tripSpan, type GameView } from "../day-tile";
import { edgeDay, edgeId, eventEdgesOn, resize, travelEdge, tripEdgesOn, type Edge, type Resized } from "../edges";
import type { HolidayRegion } from "../holidays";
import { holidayStyle, kindStyle } from "../kinds";
import { dayIn, eachDay, groupByDay, monthGrid, shiftMonth, type CalendarItem, type UserEvent } from "../model";
import { draftPartyId, planOf, withDraft, type PlanData } from "../plan-data";
import { buildStays, legKey, legOf, routesOf, travelDays, type Stay, type TravelDay } from "../stays";
import { gamePlace } from "../places";
import { useCalendarRequest } from "./calendar-requests";
import { CalendarItemRow } from "./calendar-item-row";
import { ConflictCard, conflictReason } from "./conflict-card";
import { EventForm } from "./event-form";
import { RouteCard } from "./route-card";
import { StayCard } from "./stay-card";
import { TeamSchedulePicker } from "./team-schedule-picker";
import { CalendarTripForm } from "./trip-form";
import { TravelDayForm } from "./travel-day-form";
import { travelLabel } from "./travel-label";
import { useEdgeDrag } from "./use-edge-drag";
import { dateTimeFormat } from "@/lib/intl";

type AlertLevel = "severe" | "warning";

/** Worst alert on each day, from the forecast and from official warnings, over every stay's weather window. */
function alertsByDay(
  stays: Stay[],
  weather: Record<string, StayWeather>,
  weatherAlerts: WeatherAlert[],
): Map<string, AlertLevel> {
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
  for (const a of weatherAlerts) for (const day of a.days) mark(day, a.level);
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
  practice: 5,
  other_game: 5,
  personal: 6,
  other: 6,
};

/** How long the day card takes to fade in and out, in ms; in step with its `duration-*` class. */
const FADE_MS = 200;

/** What a dialog over the calendar is for. */
type Editing =
  | { kind: "add"; day: string }
  | { kind: "event"; event?: UserEvent; type?: EventType; day: string }
  | { kind: "trip"; trip?: Trip; day: string }
  | { kind: "flight"; trip: Trip; flight?: Flight; day: string }
  /** `day`: where a dragged travel day landed, for her to look at before it is saved. */
  | { kind: "travelDay"; travel: TravelDay; day?: string };

/** The worst clash of a day, for its block: one she can't do, one worth a look, or only kept ones. */
function worstOf(list: Conflict[] | undefined): "hard" | "soft" | "kept" | undefined {
  if (!list?.length) return undefined;
  const open = list.filter((c) => !c.kept);
  if (!open.length) return "kept";
  return open.some((c) => c.severity === "hard") ? "hard" : "soft";
}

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
  travelWeather = {},
  weatherAlerts = [],
  openDay,
  trips = [],
  plan,
  homeCity,
  scores = [],
  myTeams = {},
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
  /** That day's weather where a travel day takes her, by item key, where her stays' weather doesn't say. */
  travelWeather?: Record<string, DayForecast>;
  /** Weather alerts for the days ahead where her games and trips take her, with why they matter. */
  weatherAlerts?: WeatherAlert[];
  /** A day to open on arrival (a notification's link). */
  openDay?: string;
  /** Her trips: their days, from the day she leaves to the day she is back, are trip days, like her days on the road. */
  trips?: Trip[];
  /** Her plans, for the clash checks; without them, no clashes show. */
  plan?: PlanData;
  /** Her home city's English name, where the last travel day of a trip takes her. */
  homeCity: string;
  /** Today's games on the league scoreboard, kept live while one of the month's games is on. */
  scores?: ScoreRow[];
  /** The team she picked each of her games from, by game id. */
  myTeams?: Record<string, string>;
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
  // Clashes kept or put back, before the server says so.
  const [keptNow, setKept] = useOptimistic(new Map<string, boolean>(), (current, [key, kept]: [string, boolean]) =>
    new Map(current).set(key, kept),
  );
  const [resolving, startTransition] = useTransition();
  const spans = useMemo(() => trips.map(tripSpan), [trips]);
  // Her plans as they are on screen (games just removed are gone), and their clashes.
  const livePlan = useMemo(() => {
    if (!plan) return undefined;
    const acks = new Set(plan.acks);
    for (const [key, kept] of keptNow) {
      if (kept) acks.add(key);
      else acks.delete(key);
    }
    return { ...plan, games: plan.games.filter((g) => !removed.has(g.id)), acks: [...acks] };
  }, [plan, removed, keptNow]);
  const livePlanned = useMemo(() => (livePlan ? planOf(livePlan) : undefined), [livePlan]);
  const settled = useMemo(() => (livePlanned ? findConflicts(livePlanned) : []), [livePlanned]);
  // Her runs away from home, each from leaving to getting back, for the route on their days.
  const routes = useMemo(() => (livePlanned ? routesOf(livePlanned.travel) : []), [livePlanned]);

  // Travel days she dropped, on the day her games called for, so she can put them back.
  const dropped = useMemo(() => {
    if (!plan) return [];
    const stays = buildStays(plan.games, gamePlace, plan.home, plan.trips.map(tripSpan));
    const off = new Set(plan.moves.filter((m) => m.day === null).map(legKey));
    return travelDays(stays).filter((t) => off.has(legKey(legOf(t))));
  }, [plan]);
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
  const alerts = useMemo(() => alertsByDay(stays, weather, weatherAlerts), [stays, weather, weatherAlerts]);
  const { working, away } = useMemo(
    () =>
      dayMarks({
        stays,
        // All of it, so a stay's travel on from a city she went on to counts across a month's end.
        travel: livePlanned?.travel ?? visible.flatMap((i) => (i.travel ? [i.travel] : [])),
        trips: spans,
        items: visible,
      }),
    [stays, livePlanned, visible, spans],
  );
  // Today's scores, checked again every 20 seconds while one of this month's games on the calendar is on.
  const shownGameIds = useMemo(() => new Set(visible.flatMap((i) => (i.game ? [i.game.id] : []))), [visible]);
  const liveRows = useLiveScores(scores, locale, (row) => shownGameIds.has(row.id));
  const scoreById = useMemo(() => new Map(liveRows.map((r) => [r.id, r])), [liveRows]);
  /** Her team's side in a game: the team she picked it from, or the team schedule she follows. */
  const sideOf = (item: CalendarItem): "home" | "away" | undefined => {
    const { home, away } = item.game!;
    const mine = (item.kind === "game" && myTeams[item.game!.id]) || undefined;
    const pick =
      mine ??
      (following.includes(home.team.id) ? home.team.id : following.includes(away.team.id) ? away.team.id : undefined);
    return pick === home.team.id ? "home" : pick === away.team.id ? "away" : undefined;
  };
  /** Where a travel item takes her, in the reader's words. */
  const placeName = (item: CalendarItem): string | undefined => {
    const to = destinationOf(item);
    if (!to) return undefined;
    if (to.kind === "airport") return to.code;
    return cityName(to.kind === "home" ? homeCity : to.name, locale);
  };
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
      if (travelWeather[item.key]) return travelWeather[item.key];
      const stayId = item.game ? stayOfGame.get(item.game.id) : item.travel?.to?.id;
      return stayId ? byStay.get(stayId)?.get(item.day) : undefined;
    };
  }, [stays, weather, travelWeather]);
  // The day whose details are showing: in a card beside it with a mouse (on hover, or held open by a click),
  // in a sheet on a touch screen.
  const [shownDay, setShownDay] = useState<{ day: string; anchor: DOMRect; held: boolean; sheet: boolean }>();
  const [editingHere, setEditing] = useState<Editing | null>(null);
  // "Add event" in the page header opens here, where her plans are; closing the dialog takes both.
  const { request, done } = useCalendarRequest();
  const editing: Editing | null = editingHere ?? (request ? { kind: "event", day: request.day } : null);
  const close = useCallback(() => {
    setEditing(null);
    done?.();
  }, [done]);
  /**
   * Where a dragged edge lands. Nothing new clashes: it is saved at once. Something does: the edit form opens
   * with the new days, showing the clashes, for her to save anyway or change.
   */
  const onDrop = (edge: Edge, day: string) => {
    const landed = resize(edge, day, plan);
    if (!landed.changed) return;
    const fresh =
      livePlan &&
      newConflicts(settled, findConflicts(planOf(withDraft(livePlan, landed.draft))), draftPartyId(landed.draft));
    const review = () => {
      if (edge.kind === "trip")
        setEditing({ kind: "trip", trip: { ...edge.trip, startsOn: landed.from, endsOn: landed.to }, day: landed.day });
      else if (edge.kind === "event" && landed.draft.kind === "event")
        setEditing({ kind: "event", event: landed.draft.event, day: landed.day });
      else if (edge.kind === "travel") setEditing({ kind: "travelDay", travel: edge.travel, day: landed.day });
    };
    if (fresh?.length) return review();
    startTransition(async () => {
      setLanding(landed);
      let result: GuardedResult;
      if (edge.kind === "trip") result = await resizeTrip(edge.trip.id, landed.from, landed.to);
      else if (edge.kind === "event") result = await resizeEvent(edge.event.id, landed.from, landed.to);
      else {
        const move = landed.draft.kind === "move" ? landed.draft.move : undefined;
        result = await saveTravelDay(move!.stayId, move!.leg, landed.day);
      }
      // The server saw a clash the calendar didn't (her plans changed elsewhere): she looks at it first.
      if (result.conflicts?.length) review();
    });
  };
  /** What is being dragged, in her words. */
  const draggedName = (edge: Edge) =>
    edge.kind === "trip"
      ? edge.trip.name
      : edge.kind === "event"
        ? edge.event.title
        : travelLabel(edge.travel, locale, t);

  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pointer = useRef<string>("mouse");
  const popover = useRef<HTMLDivElement>(null);
  // An edge being dragged (or just dropped, while it saves): where it would be, and what it would clash with.
  const [landing, setLanding] = useOptimistic<Resized | undefined>(undefined);
  const { drag, grab, press, release, swallowClick } = useEdgeDrag(onDrop, () => {
    clearTimeout(hoverTimer.current);
    setShownDay(undefined);
  });
  const dragged = drag ? resize(drag.edge, drag.day, plan) : landing;
  // Where the dragged edge's span was, so the days it would leave can fade.
  const origin = drag ? resize(drag.edge, edgeDay(drag.edge), plan) : undefined;
  const draggedConflicts = useMemo(
    () => (livePlan && dragged?.changed ? findConflicts(planOf(withDraft(livePlan, dragged.draft))) : undefined),
    [livePlan, dragged],
  );
  const conflicts = draggedConflicts ?? settled;
  const draggedClashes =
    dragged && draggedConflicts ? newConflicts(settled, draggedConflicts, draftPartyId(dragged.draft)) : [];
  const clashesByDay = useMemo(() => conflictsByDay(conflicts), [conflicts]);
  const monthClashes = useMemo(
    () => conflicts.filter((c) => !c.kept && c.days.some((d) => d.startsWith(month))),
    [conflicts, month],
  );
  const show = (day: string, cell: HTMLElement, held: boolean) => {
    clearTimeout(hoverTimer.current);
    setShownDay({ day, anchor: cell.getBoundingClientRect(), held, sheet: pointer.current === "touch" });
  };
  // A hovered card waits a moment before opening and closing, so passing over days doesn't flash them.
  const hoverIn = (day: string, cell: HTMLElement) => {
    clearTimeout(hoverTimer.current);
    if (shownDay?.held || drag) return;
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
  // A notification's link opens its day, held open (a sheet on a phone), once the grid is laid out.
  useEffect(() => {
    if (!openDay) return;
    const frame = requestAnimationFrame(() => {
      const cell = document.querySelector<HTMLElement>(`[data-day="${openDay}"]`);
      if (!cell) return;
      pointer.current = window.matchMedia("(pointer: coarse)").matches ? "touch" : "mouse";
      cell.scrollIntoView({ block: "center" });
      show(openDay, cell, true);
    });
    return () => cancelAnimationFrame(frame);
  }, [openDay]);

  const [y, m] = month.split("-").map(Number);
  const monthLabel = dateTimeFormat(intlLocale[locale], {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    dateTimeFormat(intlLocale[locale], { weekday: "short", timeZone: "UTC" }).format(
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

  const eventById = (id: string) => plan?.events.find((e) => e.id === id);
  /** Does what a clash's button says. */
  const onResolve = (r: Resolution, c: Conflict) => {
    if (r.kind === "editEvent") {
      const event = eventById(r.eventId);
      if (event) setEditing({ kind: "event", event, day: event.startsOn });
      return;
    }
    if (r.kind === "deleteEvent" && !confirm(t("calendar.confirmDelete"))) return;
    startTransition(async () => {
      switch (r.kind) {
        case "removeGame":
          remove(r.gameId);
          return removeMyGame(r.gameId);
        case "deleteEvent":
          return deleteEvent(r.eventId);
        case "moveTravel":
          return moveTravelDay(r.stayId, r.leg, r.day);
        case "setTripDates":
          return setTripDates(r.tripId, r.startsOn, r.endsOn);
        case "splitTrip":
          return splitTrip(r.tripId, r.travelDay, r.city, r.part);
        case "keep":
          setKept([c.key, true]);
          return keepConflict(c.key);
      }
    });
  };
  const onUndoKeep = (c: Conflict) =>
    startTransition(async () => {
      setKept([c.key, false]);
      await unkeepConflict(c.key);
    });
  const onEditItem = (item: CalendarItem) => {
    if (item.event) setEditing({ kind: "event", event: eventById(item.event.id) ?? item.event, day: item.day });
    else if (item.travel) setEditing({ kind: "travelDay", travel: item.travel });
    else if (item.flight) {
      const trip = trips.find((tr) => tr.id === item.flight!.trip.id);
      if (trip) setEditing({ kind: "flight", trip, flight: item.flight.flight, day: item.day });
    }
  };
  const tripsOn = (day: string) =>
    trips.filter((trip) => {
      const span = tripSpan(trip);
      return span.startsOn <= day && span.endsOn >= day;
    });

  /**
   * A day's clashes first, then its games, events, trips and stays, with "Add" for something new on it: beside
   * the title in the card, at the bottom of the sheet (which has the title in its own header). Any day takes
   * more: an event on a travel day moves the travel out of its way (see EventForm).
   */
  const dayDetails = (day: string, inSheet = false) => {
    const list = byDay.get(day) ?? [];
    const dayStays = stays.filter(
      (st) => st.weatherFrom <= day && st.weatherTo >= day && !st.games.every((g) => removed.has(g.id)),
    );
    const clashes = clashesByDay.get(day) ?? [];
    const dayTrips = tripsOn(day);
    const droppedHere = dropped.filter((d) => d.day === day);
    const dayRoutes = routes.filter((r) => r[0].day <= day && day <= r.at(-1)!.day);
    const dayAlerts = weatherAlerts.filter((a) => a.days.includes(day));
    const add = (size: "sm" | "md") => (
      <Button
        size={size}
        variant="secondary"
        onClick={() => {
          setEditing({ kind: "add", day });
        }}
      >
        <Plus className="size-4" /> {t("common.add")}
      </Button>
    );
    return (
      <div className="grid grid-cols-1 gap-3">
        {!inSheet && (
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{formatDay(day, locale, { weekday: "long" })}</h2>
            {add("sm")}
          </div>
        )}
        {clashes.map((c) => (
          <ConflictCard key={c.key} conflict={c} pending={resolving} onResolve={onResolve} onUndo={onUndoKeep} />
        ))}
        {dayAlerts.length > 0 && <WeatherAlertList alerts={dayAlerts} />}
        {list.length || droppedHere.length ? (
          <ul className="grid grid-cols-1 gap-1">
            {list.map((item) => (
              <li key={item.key}>
                <CalendarItemRow
                  item={item}
                  forecast={forecastFor(item)}
                  unit={unit}
                  onEdit={onEditItem}
                  onRemove={onRemove}
                  onAdd={adding.has(item.game?.id ?? "") ? undefined : onAdd}
                />
              </li>
            ))}
            {droppedHere.map((travel) => (
              <li
                key={`dropped-${travel.day}`}
                className="flex items-center gap-3 rounded-2xl p-2.5 text-sm text-white/55"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/[0.05]">
                  <Plane aria-hidden className="size-5 opacity-50" />
                </span>
                <span className="min-w-0 flex-1">{t("calendar.travelDay.dropped")}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={resolving}
                  onClick={() => {
                    const { stayId, leg } = legOf(travel);
                    startTransition(() => resetTravelDay(stayId, leg));
                  }}
                >
                  {t("calendar.travelDay.reset", { day: formatDay(travel.day, locale) })}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          !dayTrips.length &&
          !dayRoutes.length && <p className="py-4 text-center text-white/45">{t("calendar.nothingThisDay")}</p>
        )}
        {dayRoutes.map((route) => (
          <RouteCard
            key={legKey(legOf(route[0]))}
            route={route}
            homeCity={homeCity}
            onEdit={(travel) => setEditing({ kind: "travelDay", travel })}
          />
        ))}
        {dayTrips.map((trip) => (
          <TripRow
            key={trip.id}
            trip={trip}
            onEdit={() => setEditing({ kind: "trip", trip, day })}
            onAddFlight={() => setEditing({ kind: "flight", trip, day })}
            onDelete={() => {
              if (!confirm(t("calendar.trip.confirmDelete"))) return;
              startTransition(() => deleteTripItem("trips", trip.id));
            }}
          />
        ))}
        {dayStays.map((stay) => (
          <StayCard
            key={stay.id}
            stay={stay}
            weather={weather[stay.id]}
            unit={unit}
            selectedDay={day}
            shownAbove={dayAlerts}
          />
        ))}
        {inSheet && add("md")}
      </div>
    );
  };

  const editingTitle = (() => {
    switch (editing?.kind) {
      case "add":
        return t("calendar.addTo", { day: formatDay(editing.day, locale) });
      case "event":
        return editing.event ? t("calendar.editEvent") : t("calendar.addEvent");
      case "trip":
        return editing.trip ? t("calendar.trip.edit") : t("calendar.addTrip");
      case "flight":
        return editing.flight ? t("calendar.trip.editFlight") : t("calendar.trip.addFlight");
      case "travelDay":
        return t("calendar.travelDay.title");
      default:
        return "";
    }
  })();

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

        {monthClashes.length > 0 && (
          <section
            aria-label={
              monthClashes.length === 1
                ? t("calendar.conflicts.one")
                : t("calendar.conflicts.many", { n: monthClashes.length })
            }
            data-month-conflicts
            className="mx-1 mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-rose-500/10 px-3 py-2.5 ring-1 ring-rose-400/40 ring-inset sm:mb-4"
          >
            <span className="flex items-center gap-2 font-semibold text-rose-300">
              <CalendarX2 aria-hidden className="size-4 shrink-0" />
              {monthClashes.length === 1
                ? t("calendar.conflicts.one")
                : t("calendar.conflicts.many", { n: monthClashes.length })}
            </span>
            <ul className="flex min-w-0 flex-wrap gap-1.5">
              {monthClashes.map((c) => {
                const day = c.days.find((d) => d.startsWith(month)) ?? c.days[0];
                return (
                  <li key={c.key} className="min-w-0">
                    <button
                      type="button"
                      title={conflictReason(c, locale, t)}
                      onClick={() => {
                        const cell = document.querySelector<HTMLElement>(`[data-day="${day}"]`);
                        if (cell) show(day, cell, true);
                      }}
                      className="flex max-w-full items-center gap-1.5 rounded-full bg-ink-900/60 px-2.5 py-1 text-sm font-medium hover:bg-white/10"
                    >
                      <span className="text-white/60 tabular">{formatDay(day, locale, { weekday: undefined })}</span>
                      <span className="truncate">{t(`calendar.conflicts.kinds.${c.kind}`)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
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
                const tile = dayTile(list);
                const isSelected = day === shownDay?.day;
                const isToday = day === today;
                const isWorkDay = working.has(day);
                const alert = alerts.get(day);
                const clash = worstOf(clashesByDay.get(day));
                // Two games share the block; more than that are counted, like what doesn't fit beside a game.
                const shownGames = tile.games.slice(0, 2);
                // Beside a game or a flight, her first own event still shows (wider than a phone) under it; a
                // game on a travel day has no room left, so there it is counted.
                const own =
                  tile.layout === "plain" || tile.layout === "gameTravel"
                    ? undefined
                    : tile.others.find((i) => i.event);
                const chips = tile.layout === "plain" ? tile.others.slice(0, 3) : own ? [own] : [];
                const hidden =
                  tile.layout === "plain"
                    ? tile.others.length - chips.length
                    : tile.others.length + tile.games.length - shownGames.length;
                // Phones count the event beside a game with the rest.
                const hiddenOnPhone = tile.layout === "plain" ? hidden : hidden + chips.length;
                const view = (item: CalendarItem) => gameView(item.game!, scoreById.get(item.game!.id), locale);
                // The edges that can be dragged from this day: a trip's or a stay's at the day's sides, an
                // event's on its chip.
                const tileEdges = tile.travel?.travel
                  ? [travelEdge(tile.travel.travel)]
                  : tile.travel?.event
                    ? eventEdgesOn(day, eventById(tile.travel.event.id) ?? tile.travel.event)
                    : [];
                const sides = [...tripEdgesOn(day, trips), ...tileEdges];
                const sideEdges = {
                  start: sides.find((e) => e.side === "start"),
                  end: sides.find((e) => e.side === "end"),
                };
                const chipEdges = new Map(
                  chips.flatMap((i) => (i.event ? [[i.key, eventEdgesOn(day, eventById(i.event.id) ?? i.event)]] : [])),
                );
                const inDrag = dragged && day >= dragged.from && day <= dragged.to;
                const leftBehind = origin && !inDrag && day >= origin.from && day <= origin.to;
                return (
                  <button
                    key={day}
                    type="button"
                    data-day={day}
                    onPointerDown={(e) => {
                      pointer.current = e.pointerType;
                      const target = e.target as HTMLElement;
                      const cell = e.currentTarget;
                      const x = e.clientX;
                      press(e, () => edgeUnder(target, x, cell, sideEdges, chipEdges));
                    }}
                    onPointerMove={release}
                    onPointerUp={release}
                    onPointerCancel={release}
                    onPointerEnter={(e) => e.pointerType === "mouse" && hoverIn(day, e.currentTarget)}
                    onPointerLeave={(e) => e.pointerType === "mouse" && hoverOut()}
                    onFocus={(e) => e.currentTarget.matches(":focus-visible") && show(day, e.currentTarget, false)}
                    onClick={(e) => {
                      if (swallowClick()) return;
                      if (shownDay?.held && shownDay.day === day) hide();
                      else show(day, e.currentTarget, true);
                    }}
                    data-drag={inDrag ? (day === dragged.day ? "edge" : "range") : leftBehind ? "left" : undefined}
                    aria-expanded={shownDay?.day === day}
                    aria-pressed={isSelected}
                    data-work-day={isWorkDay || undefined}
                    data-away={away.has(day) || undefined}
                    data-layout={tile.layout}
                    data-conflict={clash}
                    aria-label={dayLabel(day, list, alert, clash, locale, t)}
                    className={cn(
                      // Every block the same size, whatever is on the day; what doesn't fit is counted. A finger
                      // resting on it to drag an edge doesn't select its text or bring up a menu.
                      "group/cell relative flex h-[5.5rem] min-w-0 flex-col gap-0.5 overflow-hidden rounded-xl p-0.5 text-left align-top transition select-none [-webkit-touch-callout:none] sm:h-[7.5rem] sm:gap-1 sm:rounded-2xl sm:p-1.5 lg:h-[9rem]",
                      // The whole trip, game days, travel days and days on the road, takes one bright color, with
                      // dark text on it in both themes. Games keep their own tiles on top of it.
                      isWorkDay
                        ? "bg-trip text-on-trip ring-1 ring-trip-edge ring-inset hover:brightness-105"
                        : "bg-white/[0.03] hover:bg-white/8",
                      // Picking a day rings it; a trip day keeps its color.
                      isSelected && (isWorkDay ? "ring-2 ring-on-trip" : "bg-white/12 ring-2 ring-white/80"),
                      // Where a dragged edge would put it: dashed, with the day under the pointer solid; the days it
                      // would leave fade.
                      inDrag &&
                        cn(
                          "outline-2 -outline-offset-2",
                          isWorkDay ? "outline-on-trip" : "outline-white/75",
                          day === dragged.day ? "outline-solid" : "outline-dashed",
                        ),
                      leftBehind && "opacity-45",
                    )}
                  >
                    {sideEdges.start && (
                      <Grip edge={sideEdges.start} onPointerDown={grab(sideEdges.start)} solid={isWorkDay} />
                    )}
                    {sideEdges.end && (
                      <Grip edge={sideEdges.end} onPointerDown={grab(sideEdges.end)} solid={isWorkDay} />
                    )}
                    <span className="flex h-5 min-w-0 shrink-0 items-center sm:h-7 sm:gap-1">
                      <span
                        className={cn(
                          // Phones: as wide as the number, so a plane and a count still fit beside it.
                          "grid h-5 min-w-4 shrink-0 place-items-center rounded-full px-0.5 text-[11px] font-semibold tabular sm:size-7 sm:px-0 sm:text-sm",
                          isToday && "min-w-5 bg-court-400 text-night",
                          isWorkDay && !isToday && "font-bold",
                        )}
                      >
                        {Number(day.slice(8))}
                      </span>
                      {/* Phones: the plane beside the day; wider, its own line with where to and the weather. */}
                      {tile.layout === "gameTravel" && (
                        <Plane aria-hidden strokeWidth={2.5} className="size-3 shrink-0 text-on-trip sm:hidden" />
                      )}
                      <span className="ml-auto flex shrink-0 items-center gap-0.5">
                        {tile.games.some((i) => homeGames.has(i.game!.id)) && (
                          <House aria-hidden data-home-game className="hidden size-3.5 sm:block lg:size-4" />
                        )}
                        {clash && (
                          <span
                            aria-hidden
                            data-clash-badge
                            className={cn(
                              "grid size-3.5 place-items-center rounded-full sm:size-5",
                              clash === "hard"
                                ? "bg-rose-500 text-snow"
                                : clash === "soft"
                                  ? "bg-gold-400 text-night"
                                  : "text-current opacity-55",
                            )}
                          >
                            <CalendarX2 strokeWidth={2.5} className="size-2.5 sm:size-3.5" />
                          </span>
                        )}
                        {alert && (
                          <AlertTriangle
                            aria-hidden
                            className={cn(
                              "size-3 sm:size-4",
                              isWorkDay ? "text-on-trip" : alert === "severe" ? "text-rose-400" : "text-gold-400",
                            )}
                          />
                        )}
                        {hiddenOnPhone > 0 && (
                          <span
                            data-more
                            className={cn(
                              "pr-0.5 text-[9px] leading-none font-semibold tabular sm:text-xs",
                              hidden === 0 && "sm:hidden",
                              isWorkDay ? "text-on-trip/75" : "text-white/50",
                            )}
                          >
                            <span className="sm:hidden">+{hiddenOnPhone}</span>
                            {hidden > 0 && <span className="hidden sm:inline">+{hidden}</span>}
                          </span>
                        )}
                      </span>
                    </span>
                    {tile.layout === "gameTravel" && tile.travel && (
                      <TravelLine
                        destination={placeName(tile.travel)}
                        forecast={forecastFor(tile.travel)}
                        unit={unit}
                      />
                    )}
                    {shownGames.map((item) => (
                      <GameTile
                        key={item.key}
                        size={shownGames.length > 1 ? "two" : "one"}
                        game={item.game!}
                        covered={item.kind === "game"}
                        side={sideOf(item)}
                        view={view(item)}
                        locale={locale}
                        t={t}
                      />
                    ))}
                    {tile.layout === "travel" && tile.travel && (
                      <TravelTile
                        compact={chips.length > 0}
                        destination={placeName(tile.travel)}
                        forecast={forecastFor(tile.travel)}
                        unit={unit}
                      />
                    )}
                    {chips.map((item) => (
                      <Block
                        key={item.key}
                        item={item}
                        edges={chipEdges.get(item.key)}
                        grab={grab}
                        solid={isWorkDay}
                        className={item === own ? "hidden sm:block" : undefined}
                        locale={locale}
                        t={t}
                      />
                    ))}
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
              "practice",
              "other_game",
              "personal",
              "other",
            ] as const
          ).map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              {/* In the grid a travel day is a plane on the trip color, not a colored item. */}
              {k === "travel" ? (
                <Plane aria-hidden strokeWidth={2.5} className="size-3.5" />
              ) : (
                <span className={cn("size-2 rounded-full", kindStyle[k].dot)} />
              )}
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
          <li className="flex items-center gap-1.5">
            <span className="grid size-3.5 place-items-center rounded-full bg-rose-500 text-snow">
              <CalendarX2 strokeWidth={2.5} className="size-2.5" />
            </span>
            {t("calendar.conflicts.badge")}
          </li>
        </ul>
        <p className="mt-2 px-1 text-xs text-white/40">
          <span className="pointer-coarse:hidden">{t("calendar.drag.hint")}</span>
          <span className="hidden pointer-coarse:inline">{t("calendar.drag.hintTouch")}</span>
        </p>
        {!hasGames && <p className="mt-3 px-1 text-sm text-white/50">{t("calendar.emptyMonth")}</p>}
      </Card>

      {drag && dragged && (
        <div
          role="status"
          data-drag-status
          className="pointer-events-none fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-50 mx-auto flex w-fit max-w-[calc(100vw-1.5rem)] flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-2xl bg-ink-900 px-4 py-2.5 text-sm shadow-[var(--shadow-glow)] ring-1 ring-white/15"
        >
          <span className="max-w-[16rem] truncate font-semibold">{draggedName(drag.edge)}</span>
          <span className="text-white/70 tabular">
            {dragged.from === dragged.to
              ? formatDay(dragged.from, locale, { weekday: undefined })
              : t("calendar.drag.range", {
                  from: formatDay(dragged.from, locale, { weekday: undefined }),
                  to: formatDay(dragged.to, locale, { weekday: undefined }),
                })}
          </span>
          {draggedClashes.length ? (
            <span className="flex items-center gap-1 font-semibold text-rose-300">
              <CalendarX2 aria-hidden className="size-4 shrink-0" />
              {t("calendar.drag.clashes", {
                kinds: [...new Set(draggedClashes.map((c) => t(`calendar.conflicts.kinds.${c.kind}`)))].join(", "),
              })}
            </span>
          ) : (
            <span className="flex items-center gap-1 font-medium text-mint-400">
              <Check aria-hidden className="size-4 shrink-0" />
              {t("calendar.drag.noClash")}
            </span>
          )}
        </div>
      )}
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

      <Dialog open={editing !== null} onClose={close} title={editingTitle}>
        {editing?.kind === "add" && (
          <AddMenu
            trips={tripsOn(editing.day)}
            onPick={(kind, trip) =>
              setEditing(
                kind === "trip"
                  ? { kind: "trip", day: editing.day }
                  : kind === "flight"
                    ? { kind: "flight", trip: trip!, day: editing.day }
                    : { kind: "event", type: kind === "travel" ? "travel" : undefined, day: editing.day },
              )
            }
          />
        )}
        {editing?.kind === "event" && (
          <EventForm
            event={editing.event}
            defaultDay={editing.day}
            defaultType={editing.type}
            plan={plan}
            onDone={close}
          />
        )}
        {editing?.kind === "trip" && (
          <CalendarTripForm trip={editing.trip} defaultDay={editing.day} plan={plan} onDone={close} />
        )}
        {editing?.kind === "flight" && (
          <div className="grid gap-4">
            <FlightForm tripId={editing.trip.id} flight={editing.flight} defaultDay={editing.day} onDone={close} />
            {editing.flight && (
              <Button
                variant="danger"
                disabled={resolving}
                onClick={() => {
                  if (!confirm(t("calendar.trip.confirmDeleteFlight"))) return;
                  startTransition(async () => {
                    await deleteTripItem("flights", editing.flight!.id);
                    close();
                  });
                }}
              >
                <Trash2 className="size-4" /> {t("calendar.trip.deleteFlight")}
              </Button>
            )}
          </div>
        )}
        {editing?.kind === "travelDay" && (
          <TravelDayForm
            travel={editing.travel}
            initialDay={editing.day}
            plan={plan}
            homeCity={homeCity}
            onDone={close}
          />
        )}
      </Dialog>
    </div>
  );
}

/** A tile's team logo: crisp at twice its size, never cropped. */
function Logo({ src, className }: { src: string; className: string }) {
  return (
    <Image
      src={src}
      alt=""
      width={64}
      height={64}
      data-logo
      className={cn("pointer-events-none object-contain", className)}
    />
  );
}

/** Which side her team is on: "Away" / "客场", or "A" / "客" where a tile is narrow (a phone's, or a half tile). */
function SideTag({
  side,
  size,
  className,
  t,
}: {
  side: "home" | "away";
  size: "one" | "two";
  className?: string;
  t: Translate;
}) {
  return (
    <span
      data-side={side}
      className={cn(
        "z-10 shrink-0 rounded-full px-1 text-[8px] leading-[11px] font-bold sm:px-1.5 sm:text-[10px] sm:leading-[14px] lg:text-[11px] lg:leading-4",
        side === "home" ? "bg-court-400 text-night" : "bg-white/85 text-ink-900",
        className,
      )}
    >
      <span className={cn(size === "one" && "sm:hidden")}>
        {t(side === "home" ? "calendar.homeTag" : "calendar.awayTag")}
      </span>
      {size === "one" && <span className="hidden sm:inline">{t(side === "home" ? "games.home" : "games.away")}</span>}
    </span>
  );
}

/** A team's score in a tile: the winner's at full strength once it's over, the loser's dimmed. */
function Score({ view, role, className }: { view: GameView; role: "away" | "home"; className?: string }) {
  const s = view[role];
  return (
    <span
      data-score={role}
      className={cn(
        "shrink-0 font-extrabold whitespace-nowrap text-white tabular",
        view.state === "post" && !s.winner && "text-white/55",
        className,
        // Last, so a size in `className` doesn't drop it (tailwind-merge lets a later size replace it).
        "leading-none",
      )}
    >
      {s.score ?? "-"}
    </span>
  );
}

/** While a game is on: the quarter ("Q3", or the break) and the clock, in the live red. */
function LiveClock({ view, className }: { view: GameView; className?: string }) {
  return (
    <span
      data-clock
      className={cn("flex min-w-0 items-center gap-0.5 font-bold text-rose-400 tabular", className, "leading-none")}
    >
      <span aria-hidden className="size-1 shrink-0 animate-pulse rounded-full bg-rose-400 sm:size-1.5" />
      {/* Narrow tiles have room for one part: the running clock, else the quarter or the break. */}
      <span className={cn("truncate", view.clock && "hidden @[4.5rem]/tile:inline")}>{view.period}</span>
      {view.clock && <span>{view.clock}</span>}
    </span>
  );
}

function GameTile({
  game,
  covered,
  size = "one",
  side,
  view,
  locale,
  t,
}: {
  game: Game;
  covered: boolean;
  size?: "one" | "two";
  /** Her team's side, when she picked one of the two. */
  side?: "home" | "away";
  view: GameView;
  locale: Locale;
  t: Translate;
}) {
  const two = size === "two";
  const status = view.state === "in" ? "live" : view.state === "post" ? "final" : "pre";
  const away = game.away.team.logo;
  const home = game.home.team.logo;
  return (
    <span
      aria-hidden
      lang={locale}
      data-tile="game"
      data-game={game.id}
      data-status={status}
      data-covered={covered || undefined}
      className={cn(
        "relative block min-h-0 flex-1 overflow-hidden bg-ink-800 game-tile",
        status === "pre" && "tile-diagonal",
        two ? "rounded-md sm:rounded-lg" : "rounded-lg sm:rounded-xl",
        // A game she covers: framed in its own orange, which stands out on the trip color as well as on an ordinary
        // day in both themes (see `--color-covered`). One on a team schedule she follows: a faint hairline.
        covered
          ? "shadow-[0_0_0_1px_var(--color-covered-edge)] ring-2 ring-covered ring-inset"
          : "ring-1 ring-white/10 ring-inset",
        // The tag's size, for the logos to keep clear of it (see the tile utilities in globals.css).
        side && !two
          ? "[--tag-h:11px] [--tag-w:14px] sm:[--tag-h:14px] sm:[--tag-w:46px] lg:[--tag-h:16px] lg:[--tag-w:50px]"
          : "[--tag-h:0px] [--tag-w:0px]",
      )}
    >
      {two ? (
        <HalfTileBody view={view} status={status} away={away} home={home} />
      ) : (
        <TileBody view={view} status={status} away={away} home={home} side={side} t={t} />
      )}
    </span>
  );
}

type TileStatus = "pre" | "live" | "final";

/**
 * A game filling its day. Before tip-off: the away team's logo at the top-left, the home team's at the
 * bottom-right, and which side her team is on; nothing else. Once it's on, each team gets a row, its logo and its
 * score beside it (away above, home below, still corner to corner), with the tag or the quarter and clock between
 * them. Logos take all the room the words leave, a wide one (the Lakers') in width as well.
 */
function TileBody({
  view,
  status,
  away,
  home,
  side,
  t,
}: {
  view: GameView;
  status: TileStatus;
  away: string;
  home: string;
  side?: "home" | "away";
  t: Translate;
}) {
  if (status === "pre") {
    return (
      <>
        <Logo src={away} className="absolute top-0.5 left-0.5 tile-logo-pre object-left [--beside-tag:var(--tag-w)]" />
        <Logo src={home} className="absolute right-0.5 bottom-0.5 tile-logo-pre object-right" />
        {side && (
          <SideTag
            side={side}
            size="one"
            t={t}
            // Tall: between the logos. At least as wide as tall: in the top-right corner.
            className="absolute top-1/2 left-1/2 -translate-1/2 tile-wide:top-1 tile-wide:right-1 tile-wide:left-auto tile-wide:translate-0"
          />
        )}
      </>
    );
  }
  // A three-digit score (either team's, for the two logos to match) keeps to 10px and closer to its logo in a
  // phone's tile, where at 11px it would leave the logo too little of the width.
  const long = (view.away.score ?? 0) >= 100 || (view.home.score ?? 0) >= 100;
  const scoreText = cn(
    long ? "text-[10px] tracking-tighter" : "text-[10px] tracking-tight @[2.5rem]/tile:text-[11px]",
    "@[4.5rem]/tile:text-base @[4.5rem]/tile:tracking-normal @[6.5rem]/tile:text-xl @[7.5rem]/tile:text-2xl",
  );
  // A tile too narrow for a logo and a score side by side (a small phone's) puts the score under the logo.
  const row = cn(
    "flex min-h-0 flex-1 items-center @[4.5rem]/tile:gap-1 @max-[2.5rem]/tile:flex-col @max-[2.5rem]/tile:gap-px",
    long ? "gap-px" : "gap-0.5",
  );
  // A logo takes the row's height and the width the score leaves (stacked over it, the width and what's left).
  const logo = "h-full min-h-0 min-w-0 flex-1 @max-[2.5rem]/tile:h-auto @max-[2.5rem]/tile:w-full";
  return (
    <span className="absolute inset-0.5 flex flex-col gap-px sm:inset-1">
      <span className={row}>
        <Logo src={away} className={cn(logo, "object-left")} />
        <Score view={view} role="away" className={scoreText} />
      </span>
      {(side || status === "live") && (
        <span className="flex shrink-0 items-center justify-center gap-0.5 sm:gap-1">
          {/*
           * A phone's tile keeps the clock when the game is on, and the tag when it's over; a small phone's has
           * room for the scores and the logos only.
           */}
          {side && (
            <SideTag
              side={side}
              size="one"
              t={t}
              className={cn(status === "live" ? "hidden @[4.5rem]/tile:block" : "@max-[2.5rem]/tile:hidden")}
            />
          )}
          {status === "live" && <LiveClock view={view} className="text-[8px] sm:text-[11px] lg:text-xs" />}
        </span>
      )}
      <span className={cn(row, "flex-row-reverse @max-[2.5rem]/tile:flex-col-reverse")}>
        <Logo src={home} className={cn(logo, "object-right")} />
        <Score view={view} role="home" className={scoreText} />
      </span>
    </span>
  );
}

/**
 * One of two games sharing a day, in half the height. The logos take all the room there is: side by side before
 * tip-off; once it's on, side by side with the score between them where the tile is wide enough (stacked on a
 * tablet, "129-123" on a desktop, with the clock over it while it's on), else in two rows beside their scores (a
 * phone's). Her team's side isn't tagged here, for the room: the day's details say it.
 */
function HalfTileBody({
  view,
  status,
  away,
  home,
}: {
  view: GameView;
  status: TileStatus;
  away: string;
  home: string;
}) {
  const ends = "h-full min-h-0 min-w-0 flex-1";
  if (status === "pre") {
    return (
      <span className="absolute inset-0.5 flex items-center gap-1">
        <Logo src={away} className={cn(ends, "object-left")} />
        <Logo src={home} className={cn(ends, "object-right")} />
      </span>
    );
  }
  // Each team a column, its score under its logo: the logos get the tile's whole height but a score's, and
  // half its width each, which a wide logo (the Lakers') fills too.
  const column = "flex min-h-0 min-w-0 flex-1 flex-col items-center gap-px";
  const logo = "min-h-0 w-full flex-1";
  // In the smallest tiles (a 320px phone) a three-digit score is as wide as its column, so each keeps to its
  // outer edge: if a font renders it wider, it runs into the gap between them, never out of the tile.
  const score =
    "text-[7.5px] tracking-tighter @[2.5rem]/tile:self-center @[2.5rem]/tile:text-[9px] @[2.5rem]/tile:tracking-tight @[6rem]/tile:text-[11px]";
  return (
    <span className="absolute inset-px flex gap-px @[2.5rem]/tile:gap-0.5">
      <span className={column}>
        <Logo src={away} className={logo} />
        <Score view={view} role="away" className={cn("self-start", score)} />
      </span>
      {status === "live" && (
        <LiveClock view={view} className="hidden shrink-0 self-center text-[10px] @[6rem]/tile:flex" />
      )}
      <span className={column}>
        <Logo src={home} className={logo} />
        <Score view={view} role="home" className={cn("self-end", score)} />
      </span>
    </span>
  );
}

function Temps({ forecast, unit }: { forecast: DayForecast; unit: TempUnit }) {
  return (
    <span className="tabular">
      {formatTemp(forecast.maxC, unit)}
      <span className="font-medium opacity-70">/{formatTemp(forecast.minC, unit)}</span>
    </span>
  );
}

/** A travel day with no game: a big plane in the middle, where she's going under it, and the weather there. */
function TravelTile({
  destination,
  forecast,
  unit,
  compact = false,
}: {
  destination?: string;
  forecast?: DayForecast;
  unit: TempUnit;
  /** An event shares the block: a smaller plane, so where to still fits. */
  compact?: boolean;
}) {
  return (
    <span
      aria-hidden
      data-tile="travel"
      className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-center text-on-trip sm:gap-1"
    >
      <Plane
        strokeWidth={2.25}
        className={cn("shrink-0", compact ? "size-5 sm:size-6 lg:size-8" : "size-6 sm:size-9 lg:size-12")}
      />
      {destination && (
        <span
          data-destination
          className="max-w-full truncate text-[10px] leading-tight font-extrabold sm:text-sm lg:text-base"
        >
          {destination}
        </span>
      )}
      {forecast && (
        <span
          data-weather
          className="flex max-w-full items-center justify-center gap-0.5 text-[9px] leading-none font-bold sm:text-xs lg:text-sm"
        >
          <WeatherIcon
            condition={forecast.condition}
            className="hidden size-3.5 shrink-0 text-on-trip sm:block lg:size-4"
          />
          <span className="hidden truncate sm:inline">
            <Temps forecast={forecast} unit={unit} />
          </span>
          <span className="truncate tabular sm:hidden">{formatTemp(forecast.maxC, unit)}</span>
        </span>
      )}
    </span>
  );
}

/**
 * Travel on a game day, in a line above the game (wider than a phone): the plane, where to, the weather there. The
 * name is never cut: it runs on under the plane when it must ("Oklahoma / City", or "Philadelphia" on a line of its
 * own), and the weather shows only where there's room for both.
 */
function TravelLine({ destination, forecast, unit }: { destination?: string; forecast?: DayForecast; unit: TempUnit }) {
  return (
    <span aria-hidden data-tile="travel" className="@container/travel hidden min-w-0 shrink-0 sm:block">
      <span className="block px-0.5 py-px text-[11px] leading-[1.15] font-bold tracking-tight break-words text-on-trip @[6.5rem]/travel:text-xs @[6.5rem]/travel:tracking-normal">
        <Plane strokeWidth={2.5} className="mr-0.5 inline-block size-3.5 align-[-3px] lg:size-4" />
        {destination && <span data-destination>{destination}</span>}
        {forecast && (
          <span
            data-weather
            className="ml-1 hidden items-center gap-0.5 align-[-2px] whitespace-nowrap tabular @[6.5rem]/travel:inline-flex"
          >
            <WeatherIcon condition={forecast.condition} className="size-3.5 text-on-trip" />
            {formatTemp(forecast.maxC, unit)}
          </span>
        )}
      </span>
    </span>
  );
}

/**
 * Anything else in a day cell: key dates, holidays and her events. Phone cells are too narrow for words, so
 * phones show only an icon. On the bright trip color a chip sits on the theme's own surface, so its colors
 * still read.
 */
function Block({
  item,
  edges = [],
  grab,
  solid,
  className,
  locale,
  t,
}: {
  item: CalendarItem;
  /** The event's edges on this day, with a grip at each end of the chip. */
  edges?: Edge[];
  grab?: (edge: Edge) => (e: React.PointerEvent) => void;
  solid: boolean;
  className?: string;
  locale: Locale;
  t: Translate;
}) {
  const style = item.holiday ? { ...kindStyle.holiday, ...holidayStyle[item.holiday.region] } : kindStyle[item.kind];
  const Icon = style.icon;
  let label = "";
  if (item.keyDate) label = item.keyDate[locale === "zh" ? "zhShort" : "enShort"];
  else if (item.holiday) label = item.holiday[locale];
  else if (item.event) label = item.event.title;
  else if (item.season) label = t(`calendar.season.${item.season.milestone}`);
  return (
    <span
      aria-hidden
      data-edge-owner={edges.length ? item.key : undefined}
      className={cn("relative block shrink-0 rounded-md", solid && "bg-ink-900", className)}
    >
      <span
        className={cn(
          "flex h-4 min-w-0 items-center justify-center gap-1 rounded-md px-1 text-[10px] leading-none font-semibold sm:h-5 sm:justify-start sm:text-[11px] lg:text-xs",
          style.chip,
        )}
      >
        <Icon className="size-2.5 shrink-0 sm:size-3" />
        <span className="hidden min-w-0 flex-1 truncate sm:inline">{label}</span>
      </span>
      {grab && edges.map((edge) => <Grip key={edge.side} edge={edge} onPointerDown={grab(edge)} chip />)}
    </span>
  );
}

/**
 * The handle on an edge a mouse drags: a bar at the day's side for a trip or a stay, at a chip's end for an
 * event. It shows when the day is hovered. Touch screens have none: a finger rests on the day, then drags.
 * Keyboards change the same days in the edit forms.
 */
function Grip({
  edge,
  onPointerDown,
  solid = false,
  chip = false,
}: {
  edge: Edge;
  onPointerDown: (e: React.PointerEvent) => void;
  /** On the trip color. */
  solid?: boolean;
  /** At a chip's end, rather than the day's side. */
  chip?: boolean;
}) {
  const start = edge.side === "start";
  return (
    <span
      aria-hidden
      data-edge={edgeId(edge)}
      onPointerDown={onPointerDown}
      className={cn(
        "group/grip absolute z-10 flex cursor-ew-resize items-center justify-center opacity-0 transition-opacity group-hover/cell:opacity-100 pointer-coarse:hidden",
        chip ? "inset-y-0 w-2" : "inset-y-2 w-3",
        start ? "left-0" : "right-0",
      )}
    >
      <span
        className={cn(
          "rounded-full transition-colors",
          chip ? "h-2.5 w-0.5 bg-current" : "h-8 max-h-[60%] w-1",
          !chip && (solid ? "bg-on-trip/45 group-hover/grip:bg-on-trip" : "bg-white/35 group-hover/grip:bg-white/80"),
        )}
      />
    </span>
  );
}

/**
 * The edge a finger resting on a day lifts: an event's, on its chip; else the trip's or the stay's at the day's
 * side. When both ends are there (a one-day trip or event), the half of it under the finger says which.
 */
function edgeUnder(
  target: HTMLElement,
  x: number,
  cell: HTMLElement,
  sides: { start?: Edge; end?: Edge },
  chips: Map<string, Edge[]>,
): Edge | undefined {
  const owner = target.closest<HTMLElement>("[data-edge-owner]");
  const onChip = owner && cell.contains(owner) ? chips.get(owner.dataset.edgeOwner!) : undefined;
  const [start, end, box] = onChip?.length
    ? [onChip.find((e) => e.side === "start"), onChip.find((e) => e.side === "end"), owner!]
    : [sides.start, sides.end, cell];
  const rect = box.getBoundingClientRect();
  return x < rect.left + rect.width / 2 ? (start ?? end) : (end ?? start);
}

/** What to add to a day: an event, a travel day, a trip, or a flight on a trip that day. */
function AddMenu({
  trips,
  onPick,
}: {
  trips: Trip[];
  onPick: (kind: "event" | "travel" | "trip" | "flight", trip?: Trip) => void;
}) {
  const { t } = useI18n();
  const option =
    "flex h-14 w-full items-center gap-3 rounded-2xl bg-white/[0.04] px-4 text-left font-medium transition hover:bg-white/8";
  return (
    <ul className="grid gap-2">
      <li>
        <button type="button" className={option} onClick={() => onPick("event")}>
          <CalendarPlus aria-hidden className="size-5 text-violet-400" /> {t("calendar.addKinds.event")}
        </button>
      </li>
      <li>
        <button type="button" className={option} onClick={() => onPick("travel")}>
          <Plane aria-hidden className="size-5 text-sky-400" /> {t("calendar.addKinds.travel")}
        </button>
      </li>
      <li>
        <button type="button" className={option} onClick={() => onPick("trip")}>
          <Luggage aria-hidden className="size-5 text-court-300" /> {t("calendar.addKinds.trip")}
        </button>
      </li>
      {trips.map((trip) => (
        <li key={trip.id}>
          <button type="button" className={option} onClick={() => onPick("flight", trip)}>
            <PlaneTakeoff aria-hidden className="size-5 text-sky-400" />
            <span className="truncate">{t("calendar.addKinds.flight", { trip: trip.name })}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A trip on a day's details: its name, city and days, with edit, add flight and delete. */
function TripRow({
  trip,
  onEdit,
  onAddFlight,
  onDelete,
}: {
  trip: Trip;
  onEdit: () => void;
  onAddFlight: () => void;
  onDelete: () => void;
}) {
  const { locale, t } = useI18n();
  const span = tripSpan(trip);
  const icon =
    "grid size-10 shrink-0 place-items-center rounded-full text-white/55 transition hover:bg-white/10 hover:text-white";
  return (
    <section
      aria-label={trip.name}
      data-trip={trip.id}
      className="flex min-w-0 items-center gap-3 rounded-2xl bg-white/[0.04] p-2.5"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-trip text-on-trip">
        <Luggage aria-hidden className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{trip.name}</span>
        <span className="block truncate text-sm text-white/55">
          {[
            trip.city && cityName(trip.city, locale),
            t("calendar.stayDays", {
              from: formatDay(span.startsOn, locale, { weekday: undefined }),
              to: formatDay(span.endsOn, locale, { weekday: undefined }),
            }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      <button
        type="button"
        onClick={onAddFlight}
        aria-label={t("calendar.trip.addFlight")}
        title={t("calendar.trip.addFlight")}
        className={icon}
      >
        <PlaneTakeoff className="size-[18px]" />
      </button>
      <button
        type="button"
        onClick={onEdit}
        aria-label={t("calendar.trip.edit")}
        title={t("calendar.trip.edit")}
        className={icon}
      >
        <Pencil className="size-[18px]" />
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label={t("calendar.trip.delete")}
        title={t("calendar.trip.delete")}
        className={icon}
      >
        <Trash2 className="size-[18px]" />
      </button>
    </section>
  );
}

function dayLabel(
  day: string,
  items: CalendarItem[],
  alert: AlertLevel | undefined,
  clash: "hard" | "soft" | "kept" | undefined,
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
  if (clash && clash !== "kept") parts.push(t("calendar.conflicts.badge"));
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
