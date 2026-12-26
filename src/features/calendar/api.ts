import "server-only";

import { gameTimeZone } from "@/features/games/time";
import { getSeasonDates, getTeamSchedule } from "@/lib/espn/client";
import { createClient } from "@/lib/supabase/server";
import { buildCalendar, seasonEndYear, type CalendarItem, type UserEvent } from "./model";

/** Her events overlapping [from, to] (inclusive `YYYY-MM-DD`). */
export async function getEvents(from: string, to: string): Promise<UserEvent[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("events")
    .select("id, title, type, starts_on, start_time, ends_on, location, notes")
    .lte("starts_on", to)
    .or(`ends_on.gte.${from},and(ends_on.is.null,starts_on.gte.${from})`)
    .order("starts_on");
  if (error) throw new Error(`Could not load events: ${error.message}`);
  return data.map((e) => ({
    id: e.id,
    title: e.title,
    type: e.type,
    startsOn: e.starts_on,
    startTime: e.start_time?.slice(0, 5) ?? undefined,
    endsOn: e.ends_on ?? undefined,
    location: e.location ?? undefined,
    notes: e.notes ?? undefined,
  }));
}

/** Games of her teams, her events and league milestones between two days. */
export async function getCalendar(teamIds: string[], from: string, to: string): Promise<CalendarItem[]> {
  const years = [...new Set([seasonEndYear(from), seasonEndYear(to)])];
  const [schedules, events, seasons] = await Promise.all([
    Promise.all(teamIds.map((id) => getTeamSchedule(id))),
    getEvents(from, to),
    Promise.all(years.map((y) => getSeasonDates(y).catch(() => []))),
  ]);
  const items = buildCalendar({
    games: schedules.flat(),
    gameTimeZone: (g) => gameTimeZone(g) ?? "America/New_York",
    events,
    seasonDates: seasons.flat(),
  });
  return items.filter((i) => i.day >= from && i.day <= to);
}
