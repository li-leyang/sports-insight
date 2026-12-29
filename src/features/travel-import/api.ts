import "server-only";

import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { gmailSetup, syncUser } from "./gmail/sync";
import { EMAIL_BODY_DAYS, type ImportLogEntry } from "./types";

const DAY_MS = 86_400_000;

/** The latest emails read for the signed-in person, newest first. */
export async function getImportLog(limit = 30): Promise<ImportLogEntry[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("travel_imports")
    .select("id, collector, from_address, subject, sent_at, received_at, status, parser, summary")
    .order("received_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not load the import log: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    collector: r.collector,
    from: r.from_address ?? undefined,
    subject: r.subject ?? undefined,
    sentAt: r.sent_at ?? undefined,
    receivedAt: r.received_at,
    status: r.status,
    parser: r.parser ?? undefined,
    items: r.summary?.items ?? [],
    bodyKept: Date.now() - Date.parse(r.received_at) < EMAIL_BODY_DAYS * DAY_MS,
  }));
}

export interface GmailLink {
  /** Whether this site has the Google client and keys to link Gmail at all. */
  available: boolean;
  email?: string;
  status?: "active" | "needs_reconnect";
  lastSyncedAt?: string;
  lastError?: string;
}

export async function getGmailLink(): Promise<GmailLink> {
  const available = !!gmailSetup();
  const supabase = await createClient();
  if (!supabase) return { available };
  const { data, error } = await supabase.rpc("my_gmail_connection");
  if (error) throw new Error(`Could not load the Gmail link: ${error.message}`);
  const link = data?.[0];
  return link
    ? {
        available,
        email: link.email,
        status: link.status,
        lastSyncedAt: link.last_synced_at ?? undefined,
        lastError: link.last_error ?? undefined,
      }
    : { available };
}

/** How stale a linked account may be when its owner opens Trips before it is checked again (after the page). */
const FRESH_MS = 10 * 60_000;

/** Between scheduled syncs, opening Trips checks Gmail in the background, so a new booking shows on reload. */
export function syncGmailIfStale(userId: string, link: GmailLink, now = Date.now()) {
  if (link.status !== "active" || (link.lastSyncedAt && now - Date.parse(link.lastSyncedAt) < FRESH_MS)) return;
  const setup = gmailSetup();
  if (!setup) return;
  after(() => syncUser(setup, userId).catch((e) => console.error(`Gmail sync on open failed: ${e.message}`)));
}
