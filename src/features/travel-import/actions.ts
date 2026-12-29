"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUserClient } from "@/lib/auth";
import type { TravelImportResult } from "@/lib/supabase/database.types";
import { gmailSetup, syncUser, unlinkGmail } from "./gmail/sync";
import { importAsUser, retryAsUser } from "./ingest";
import { fromPastedText, fromRawEmail } from "./message";

/** Imports change trips, which show on Trips, Today and the calendar. */
function refreshTripPages() {
  revalidatePath("/[locale]", "page");
  revalidatePath("/[locale]/trips", "page");
  revalidatePath("/[locale]/calendar", "page");
}

export type AddEmailState =
  | { ok: false; error?: "empty" | "tooLarge" | "failed" }
  | { ok: true; result: Pick<TravelImportResult, "duplicate" | "status"> & { added: number; cancelled: number } };

/** Most an uploaded file may be; booking emails are far smaller unless they carry big attachments. */
const MAX_FILE = 3.5 * 1024 * 1024;

/** "Missing a trip?": an .eml file saved from the mail app, or the email's text pasted in. */
export async function addEmail(_prev: AddEmailState, form: FormData): Promise<AddEmailState> {
  const file = form.get("file");
  const text = String(form.get("text") ?? "").trim();
  const hasFile = file instanceof File && file.size > 0;
  if (!hasFile && !text) return { ok: false, error: "empty" };
  if (hasFile && file.size > MAX_FILE) return { ok: false, error: "tooLarge" };
  const { supabase } = await requireUserClient();
  try {
    const message = hasFile
      ? await fromRawEmail(new Uint8Array(await file.arrayBuffer()), "upload")
      : await fromPastedText(text.slice(0, 900_000));
    const result = await importAsUser(supabase, message);
    refreshTripPages();
    const summary = result.summary ?? {};
    return {
      ok: true,
      result: {
        duplicate: result.duplicate,
        status: result.status,
        added: Number(summary.added ?? 0) + Number(summary.updated ?? 0),
        cancelled: Number(summary.cancelled ?? 0),
      },
    };
  } catch (e) {
    console.error(`Adding an email failed: ${(e as Error).message}`);
    return { ok: false, error: "failed" };
  }
}

/** Reads a kept email again with today's parsers. */
export async function retryImport(id: string): Promise<void> {
  const { supabase } = await requireUserClient();
  await retryAsUser(supabase, z.uuid().parse(id));
  refreshTripPages();
}

/** Dismisses an email that isn't a booking or can't be read. */
export async function ignoreImport(id: string): Promise<void> {
  const { supabase } = await requireUserClient();
  const { error } = await supabase.rpc("ignore_travel_import", { p_id: z.uuid().parse(id) });
  if (error) throw new Error(`Could not dismiss: ${error.message}`);
  revalidatePath("/[locale]/trips", "page");
}

export async function syncGmailNow(): Promise<void> {
  const { user } = await requireUserClient();
  const setup = gmailSetup();
  if (!setup) throw new Error("Gmail isn't set up on this site");
  await syncUser(setup, user.id);
  refreshTripPages();
}

export async function disconnectGmail(): Promise<void> {
  const { user } = await requireUserClient();
  const setup = gmailSetup();
  if (!setup) throw new Error("Gmail isn't set up on this site");
  await unlinkGmail(setup, user.id);
  revalidatePath("/[locale]/trips", "page");
}
