import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  HistoryExpiredError,
  MessageGoneError,
  messageSender,
  messagesAddedSince,
  profile,
  rawMessage,
  searchMessages,
} from "@/lib/google/gmail";
import { accessToken, GoogleGrantError, googleClient, revokeToken, type GoogleClient } from "@/lib/google/oauth";
import { createAnonClient } from "@/lib/supabase/anon";
import type { Database } from "@/lib/supabase/database.types";
import { importForUser } from "../ingest";
import { fromRawEmail } from "../message";
import { BRANDS, SENDER_QUERY } from "../parse/brands";
import { open, seal, tokenKey } from "./secret-box";

type Db = SupabaseClient<Database>;

/** Everything the Gmail link needs; undefined (and the Connect button hidden) until all of it is set. */
export interface GmailSetup {
  client: GoogleClient;
  key: Buffer;
  /** TRAVEL_SYNC_TOKEN: lets the server act for linked accounts in the database. */
  syncToken: string;
  db: Db;
}

export function gmailSetup(): GmailSetup | undefined {
  const client = googleClient();
  const key = tokenKey();
  const syncToken = process.env.TRAVEL_SYNC_TOKEN;
  const db = createAnonClient();
  return client && key && syncToken && db ? { client, key, syncToken, db } : undefined;
}

/** How far back the first sync looks, and how much one run may do (the rest waits for the next run). */
const LOOK_BACK = "newer_than:1y";
const LOOK_BACK_MAX = 300;
const PER_RUN = 40;
const SKIP_LABELS = new Set(["SPAM", "TRASH", "DRAFT", "SENT"]);

/** Runs `fn` over `items`, `size` at a time (Gmail limits requests per second per account). */
async function inBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  return out;
}

const fromBrand = (from?: string) => !!from && BRANDS.some((b) => b.from.test(from));

/** Saves a just-granted link, starting its history now (older mail comes from the look back). */
export async function saveGmailLink(setup: GmailSetup, userId: string, refreshToken: string): Promise<string> {
  const access = await accessToken(setup.client, refreshToken);
  const me = await profile(access);
  const { error } = await setup.db.rpc("travel_sync_save_gmail", {
    p_token: setup.syncToken,
    p_user: userId,
    p_email: me.emailAddress,
    p_refresh_token_enc: seal(refreshToken, setup.key),
    p_history_id: me.historyId,
  });
  if (error) throw new Error(`Could not save the Gmail link: ${error.message}`);
  return me.emailAddress;
}

export interface SyncResult {
  imported: number;
  failed: number;
  more: boolean;
}

type Account = Database["public"]["Functions"]["travel_sync_gmail_accounts"]["Returns"][number];

/**
 * One account: the messages added since the last sync (Gmail's history), then, until done, the look back
 * through the last year. Only mail from the airlines' and hotels' own addresses is fetched. A message that
 * fails is tried again next time: the history id only moves on when every new message went through.
 */
export async function syncAccount(setup: GmailSetup, account: Account): Promise<SyncResult> {
  const { db, syncToken } = setup;
  const { data: claimed } = await db.rpc("travel_sync_claim_gmail", { p_token: syncToken, p_user: account.user_id });
  if (!claimed) return { imported: 0, failed: 0, more: false };

  let historyId = account.history_id;
  let backfilled = !!account.backfilled_at;
  let imported = 0;
  let failed = 0;
  let more = false;
  try {
    const access = await accessToken(setup.client, open(account.refresh_token_enc, setup.key));
    const candidates: string[] = [];

    if (historyId) {
      try {
        const added = await messagesAddedSince(access, historyId);
        const senders = await inBatches(added.ids, 10, async (id) => {
          const sender = await messageSender(access, id);
          return sender && { id, ...sender };
        });
        candidates.push(
          ...senders
            .filter((m) => m && fromBrand(m.from) && !m.labels.some((l) => SKIP_LABELS.has(l)))
            .map((m) => m!.id),
        );
        historyId = added.historyId;
      } catch (e) {
        if (!(e instanceof HistoryExpiredError)) throw e;
        // Too long since the last sync for Gmail's history: search the last month instead.
        historyId = (await profile(access)).historyId;
        candidates.push(...(await searchMessages(access, `${SENDER_QUERY} newer_than:30d`, LOOK_BACK_MAX)));
      }
    }
    if (!backfilled) {
      historyId ??= (await profile(access)).historyId;
      candidates.push(...(await searchMessages(access, `${SENDER_QUERY} ${LOOK_BACK}`, LOOK_BACK_MAX)).reverse());
    }

    const unique = [...new Set(candidates)];
    const { data: known } = await db.rpc("travel_sync_known", {
      p_token: syncToken,
      p_user: account.user_id,
      p_refs: unique,
    });
    const todo = unique.filter((id) => !(known ?? []).includes(id));
    more = todo.length > PER_RUN;
    for (const id of todo.slice(0, PER_RUN)) {
      try {
        const message = await fromRawEmail(await rawMessage(access, id), "gmail", id);
        await importForUser(db, syncToken, account.user_id, message);
        imported++;
      } catch (e) {
        if (e instanceof GoogleGrantError) throw e;
        if (e instanceof MessageGoneError) continue; // deleted since it was listed: nothing to import
        failed++;
        console.error(`Gmail import of a message failed: ${(e as Error).message}`);
      }
    }
    if (!more && failed === 0) backfilled = true;
    const keepHistory = more || failed > 0;
    await finish(setup, account.user_id, keepHistory ? account.history_id : historyId, backfilled, "active", null);
  } catch (e) {
    const revoked = e instanceof GoogleGrantError;
    await finish(
      setup,
      account.user_id,
      null,
      false,
      revoked ? "needs_reconnect" : "active",
      revoked ? "Google access was revoked or expired" : (e as Error).message,
    );
    if (!revoked) throw e;
  }
  return { imported, failed, more };
}

async function finish(
  setup: GmailSetup,
  userId: string,
  historyId: string | null,
  backfilled: boolean,
  status: "active" | "needs_reconnect",
  error: string | null,
) {
  const { error: dbError } = await setup.db.rpc("travel_sync_finish_gmail", {
    p_token: setup.syncToken,
    p_user: userId,
    p_history_id: historyId,
    p_backfilled: backfilled,
    p_status: status,
    p_error: error,
  });
  if (dbError) throw new Error(`Could not record the Gmail sync: ${dbError.message}`);
}

async function accounts(setup: GmailSetup, userId?: string): Promise<Account[]> {
  const { data, error } = await setup.db.rpc("travel_sync_gmail_accounts", {
    p_token: setup.syncToken,
    ...(userId ? { p_user: userId } : {}),
  });
  if (error) throw new Error(`Could not list Gmail links: ${error.message}`);
  return data ?? [];
}

/** Syncs one person's linked account now (after linking, "Sync now", opening Trips). */
export async function syncUser(setup: GmailSetup, userId: string): Promise<SyncResult | undefined> {
  const [account] = await accounts(setup, userId);
  return account && account.status === "active" ? syncAccount(setup, account) : undefined;
}

/** The scheduled sync: every linked account, least recently synced first. */
export async function syncAll(setup: GmailSetup) {
  const results: { ok: boolean }[] = [];
  for (const account of await accounts(setup)) {
    if (account.status !== "active") continue;
    try {
      await syncAccount(setup, account);
      results.push({ ok: true });
    } catch (e) {
      console.error(`Gmail sync failed for an account: ${(e as Error).message}`);
      results.push({ ok: false });
    }
  }
  return { accounts: results.length, failed: results.filter((r) => !r.ok).length };
}

/** Unlinks: forgets the token and revokes it at Google. */
export async function unlinkGmail(setup: GmailSetup, userId: string): Promise<void> {
  const { data: sealed, error } = await setup.db.rpc("travel_sync_delete_gmail", {
    p_token: setup.syncToken,
    p_user: userId,
  });
  if (error) throw new Error(`Could not unlink Gmail: ${error.message}`);
  if (sealed) await revokeToken(open(sealed, setup.key)).catch(() => undefined);
}
