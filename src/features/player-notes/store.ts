/**
 * Reads of her player notes, as the signed-in reader (row level security keeps them hers). Pages render without
 * them: each read is optional (src/lib/supabase/optional.ts), so a missing table or a failed read shows a line
 * saying so, not an error page.
 */
import "server-only";

import { getAllowedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { optionalRead, type OptionalResult } from "@/lib/supabase/optional";
import { byNewest, type PlayerNote, toNote } from "./model";

const COLUMNS = "id, player_id, kind, body, noted_on, source_url, updated_at";
/** More than anyone writes; the Notes page shows them all. */
const MOST = 2000;

/** Her notes, optionally only about these players; undefined when signed out or Supabase isn't set up. */
async function read(players?: string[]): Promise<PlayerNote[] | undefined> {
  const [user, db] = await Promise.all([getAllowedUser(), createClient()]);
  if (!user || !db) return undefined;
  if (players && players.length === 0) return [];
  let query = db.from("player_notes").select(COLUMNS).eq("user_id", user.id);
  if (players) query = query.in("player_id", players);
  const { data, error } = await query.order("noted_on", { ascending: false }).limit(MOST);
  if (error) throw new Error(`Reading player notes failed: ${error.message}`, { cause: error });
  return data.flatMap((row) => toNote(row) ?? []).sort(byNewest);
}

export type NotesRead = OptionalResult<PlayerNote[] | undefined>;

/** Her notes on one player. */
export function readPlayerNotes(playerId: string): Promise<NotesRead> {
  return optionalRead(`player notes for ${playerId}`, () => read([playerId]), []);
}

/** Her notes on any of these players (a game's rosters). */
export function readNotesFor(playerIds: string[]): Promise<NotesRead> {
  return optionalRead("player notes for a game", () => read([...new Set(playerIds)]), []);
}

/** All her notes, for the Notes page. */
export function readAllNotes(): Promise<NotesRead> {
  return optionalRead("all player notes", () => read(), []);
}
