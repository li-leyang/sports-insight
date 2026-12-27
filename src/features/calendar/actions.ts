"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getTeamSchedule } from "@/lib/espn/client";
import type { Game } from "@/lib/nba/types";
import { requireUserClient } from "@/lib/auth";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);

const eventSchema = z
  .object({
    id: z.uuid().optional(),
    title: z.string().trim().min(1).max(200),
    type: z.enum(["travel", "interview", "key", "personal"]),
    starts_on: day,
    ends_on: z.union([day, z.literal("")]).transform((v) => v || null),
    start_time: z.union([z.string().regex(/^\d{2}:\d{2}$/), z.literal("")]).transform((v) => v || null),
    location: optionalText(200),
    notes: optionalText(2000),
  })
  .refine((e) => !e.ends_on || e.ends_on >= e.starts_on, { path: ["ends_on"] });

/**
 * Games and events show on Today and the calendar only. Refreshing just those pages keeps the cached ESPN
 * data behind every other page (players, teams, rankings) warm.
 */
function refreshCalendarPages() {
  revalidatePath("/[locale]", "page");
  revalidatePath("/[locale]/calendar", "page");
}

export type EventFormState = { ok: boolean; error?: string };

export async function saveEvent(_prev: EventFormState, form: FormData): Promise<EventFormState> {
  const parsed = eventSchema.safeParse({
    id: form.get("id") || undefined,
    title: form.get("title") ?? "",
    type: form.get("type") ?? "personal",
    starts_on: form.get("starts_on") ?? "",
    ends_on: form.get("ends_on") ?? "",
    start_time: form.get("start_time") ?? "",
    location: form.get("location") ?? "",
    notes: form.get("notes") ?? "",
  });
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { supabase } = await requireUserClient();
  const { id, ...values } = parsed.data;
  const { error } = id
    ? await supabase.from("events").update(values).eq("id", id)
    : await supabase.from("events").insert(values);
  if (error) return { ok: false, error: "save" };
  refreshCalendarPages();
  return { ok: true };
}

export async function deleteEvent(id: string): Promise<void> {
  const { supabase } = await requireUserClient();
  const { error } = await supabase.from("events").delete().eq("id", z.uuid().parse(id));
  if (error) throw new Error(`Could not delete event: ${error.message}`);
  refreshCalendarPages();
}

const espnId = z.string().regex(/^[0-9]{1,20}$/);

/** Adds a game she covers. The game must be on that team's schedule. */
export async function addMyGame(gameId: string, teamId: string): Promise<void> {
  const game = espnId.parse(gameId);
  const team = espnId.parse(teamId);
  const schedule = await getTeamSchedule(team);
  if (!schedule.some((g) => g.id === game)) throw new Error("Game not found on that team's schedule");
  const { supabase } = await requireUserClient();
  const { error } = await supabase
    .from("my_games")
    .upsert({ game_id: game, team_id: team }, { onConflict: "user_id,game_id", ignoreDuplicates: true });
  if (error) throw new Error(`Could not add the game: ${error.message}`);
  refreshCalendarPages();
}

export async function removeMyGame(gameId: string): Promise<void> {
  const { supabase } = await requireUserClient();
  const { error } = await supabase.from("my_games").delete().eq("game_id", espnId.parse(gameId));
  if (error) throw new Error(`Could not remove the game: ${error.message}`);
  refreshCalendarPages();
}

/** A team's games that haven't been played yet, for picking games to cover. */
export async function listUpcomingGames(teamId: string): Promise<Game[]> {
  await requireUserClient();
  const games = await getTeamSchedule(espnId.parse(teamId));
  const cutoff = Date.now() - 4 * 3_600_000; // a game in progress can still be added
  return games.filter((g) => g.state !== "post" && Date.parse(g.date) >= cutoff);
}
