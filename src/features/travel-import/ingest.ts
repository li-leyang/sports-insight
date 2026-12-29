import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, TravelImportResult } from "@/lib/supabase/database.types";
import { messageRow } from "./message";
import { parseMessage } from "./parse";
import type { InboundMessage } from "./types";

type Db = SupabaseClient<Database>;

/**
 * The one way into the trips tables for every collector: parse the message here, then let the database
 * keep it and apply the rules (supabase/migrations/0012_travel_import.sql) in one transaction.
 */

/** For the signed-in person (an uploaded or pasted email). */
export async function importAsUser(supabase: Db, message: InboundMessage): Promise<TravelImportResult> {
  const outcome = parseMessage(message);
  const { data, error } = await supabase.rpc("import_travel_message", {
    p_message: messageRow(message),
    p_parsed: outcome.payload,
    p_status: outcome.status,
  });
  if (error || !data) throw new Error(`Could not import the email: ${error?.message}`);
  return data;
}

/** For the server, on behalf of a linked account (Gmail sync), with TRAVEL_SYNC_TOKEN. */
export async function importForUser(
  db: Db,
  token: string,
  userId: string,
  message: InboundMessage,
): Promise<TravelImportResult> {
  const outcome = parseMessage(message);
  const { data, error } = await db.rpc("travel_sync_import", {
    p_token: token,
    p_user: userId,
    p_message: messageRow(message),
    p_parsed: outcome.payload,
    p_status: outcome.status,
  });
  if (error || !data) throw new Error(`Could not import the email: ${error?.message}`);
  return data;
}

/** Reads a kept message again with today's parsers. */
export async function retryAsUser(supabase: Db, id: string): Promise<TravelImportResult> {
  const { data: row, error: readError } = await supabase
    .from("travel_imports")
    .select("id, message_id, collector, collector_ref, from_address, subject, sent_at, html, text_body, structured")
    .eq("id", id)
    .single();
  if (readError || !row) throw new Error(`Import not found: ${readError?.message}`);
  // Past EMAIL_BODY_DAYS the body is cleared; reading nothing would only mark the entry "not a booking".
  if (!row.html && !row.text_body && !row.structured) throw new Error("This email is no longer kept");
  const outcome = parseMessage({
    messageId: row.message_id,
    collector: row.collector,
    collectorRef: row.collector_ref ?? undefined,
    from: row.from_address ?? undefined,
    subject: row.subject ?? undefined,
    sentAt: row.sent_at ?? undefined,
    html: row.html ?? undefined,
    text: row.text_body ?? undefined,
    structured: row.structured ?? undefined,
  });
  const { data, error } = await supabase.rpc("retry_travel_import", {
    p_id: id,
    p_parsed: outcome.payload,
    p_status: outcome.status,
  });
  if (error || !data) throw new Error(`Could not read the email again: ${error?.message}`);
  return data;
}
