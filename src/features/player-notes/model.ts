/**
 * Her private notes on players (supabase/migrations/0033_player_notes.sql): the kinds, the form's validation and
 * the search. Pure, unit tested in tests/unit/player-notes.test.ts. Notes are hers alone and never go to a model.
 */
import { z } from "zod";
import { normalizeName } from "@/i18n/names";
import type { PlayerNoteKind } from "@/lib/supabase/database.types";

/** In the order the player page shows them. */
export const NOTE_KINDS = [
  "likes",
  "avoid",
  "background",
  "gossip",
  "interview_tips",
] as const satisfies readonly PlayerNoteKind[];
export type NoteKind = (typeof NOTE_KINDS)[number];

const isNoteKind = (value: unknown): value is NoteKind => NOTE_KINDS.includes(value as NoteKind);

export interface PlayerNote {
  id: string;
  playerId: string;
  kind: NoteKind;
  body: string;
  /** `YYYY-MM-DD`. */
  notedOn: string;
  sourceUrl?: string;
  updatedAt: string;
}

export const NOTE_MAX = 2000;

/** A real day, `YYYY-MM-DD` (not 2026-02-30). */
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const date = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(v);
  });

/** An http(s) link, or nothing. */
const sourceUrl = z
  .string()
  .trim()
  .max(NOTE_MAX)
  .transform((v) => v || null)
  .refine((v) => {
    if (v === null) return true;
    if (/\s/.test(v)) return false;
    try {
      const url = new URL(v);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  });

/** The note form, as the database takes it (checked again there). */
export const noteSchema = z.object({
  id: z.union([z.uuid(), z.literal("")]),
  player_id: z.string().regex(/^\d{1,20}$/),
  kind: z.enum(NOTE_KINDS),
  body: z.string().trim().min(1).max(NOTE_MAX),
  noted_on: day,
  source_url: sourceUrl,
});

/** A stored row as the app uses it. */
export function toNote(row: {
  id: string;
  player_id: string;
  kind: string;
  body: string;
  noted_on: string;
  source_url: string | null;
  updated_at: string;
}): PlayerNote | undefined {
  if (!isNoteKind(row.kind)) return undefined;
  return {
    id: row.id,
    playerId: row.player_id,
    kind: row.kind,
    body: row.body,
    notedOn: row.noted_on,
    sourceUrl: row.source_url ?? undefined,
    updatedAt: row.updated_at,
  };
}

/** Newest first: by the day noted, then the last edit. */
export function byNewest(a: PlayerNote, b: PlayerNote): number {
  return b.notedOn.localeCompare(a.notedOn) || b.updatedAt.localeCompare(a.updatedAt);
}

/** A player's notes by kind, in NOTE_KINDS order, newest first within each; kinds without notes are left out. */
export function groupByKind(notes: PlayerNote[]): { kind: NoteKind; notes: PlayerNote[] }[] {
  return NOTE_KINDS.map((kind) => ({ kind, notes: notes.filter((n) => n.kind === kind).sort(byNewest) })).filter(
    (g) => g.notes.length > 0,
  );
}

/**
 * Whether a note matches a search: every word of it is in the note's text, its source link, or the player's
 * names (English or Chinese), accents and case aside. An empty search matches everything.
 */
export function matchesNote(note: PlayerNote, query: string, playerNames: string[]): boolean {
  const words = normalizeName(query).split(" ").filter(Boolean);
  if (!words.length) return true;
  const haystack = normalizeName([note.body, note.sourceUrl ?? "", ...playerNames].join(" "));
  // Chinese has no spaces: a word matches inside the text, and "阿德托昆博" matches "扬尼斯·阿德托昆博".
  return words.every((w) => haystack.includes(w));
}

/** The host of a source link, for showing it short ("espn.com"). */
export function sourceHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
