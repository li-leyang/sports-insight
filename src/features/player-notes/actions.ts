"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUserClient } from "@/lib/auth";
import { noteSchema } from "./model";

export type NoteFormState = { ok: boolean; error?: "invalid" | "failed"; saved?: number };

/** Her notes show on the player's page, the Notes page, and beside the prep and post-game tools. */
function refreshNotePages() {
  revalidatePath("/[locale]/players/[id]", "page");
  revalidatePath("/[locale]/notes", "page");
  revalidatePath("/[locale]/games/[id]", "page");
  revalidatePath("/[locale]/games/[id]/postgame", "page");
  revalidatePath("/[locale]/prep", "page");
}

const FIELDS = ["id", "player_id", "kind", "body", "noted_on", "source_url"] as const;

/** Adds a note, or changes one of hers (`id` set). Row level security keeps anyone else's out of reach. */
export async function saveNote(_prev: NoteFormState, form: FormData): Promise<NoteFormState> {
  const parsed = noteSchema.safeParse(Object.fromEntries(FIELDS.map((n) => [n, form.get(n) ?? ""])));
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { supabase } = await requireUserClient();
  const { id, player_id, ...values } = parsed.data;
  const { error } = id
    ? await supabase
        .from("player_notes")
        .update({ ...values, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("player_id", player_id)
    : await supabase.from("player_notes").insert({ player_id, ...values });
  if (error) {
    console.error("Saving a player note failed", error);
    return { ok: false, error: "failed" };
  }
  refreshNotePages();
  return { ok: true, saved: Date.now() };
}

export async function deleteNote(noteId: string): Promise<void> {
  const { supabase } = await requireUserClient();
  const { error } = await supabase.from("player_notes").delete().eq("id", z.uuid().parse(noteId));
  if (error) throw new Error(`Could not delete the note: ${error.message}`);
  refreshNotePages();
}
