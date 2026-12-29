import "server-only";

import { z } from "zod";
import { GoogleGrantError, googleUrls } from "./oauth";

/** The history id is too old for Gmail to list changes since; a full search is needed instead. */
export class HistoryExpiredError extends Error {}

/**
 * The message is gone: deleted, or a draft Gmail replaced, between being listed and being read. History lists
 * every message added since the last sync, drafts included, so this is routine, not a failure.
 */
export class MessageGoneError extends Error {}

async function get<T>(access: string, path: string, schema: z.ZodType<T>, params?: URLSearchParams): Promise<T> {
  const url = `${googleUrls().gmail}/users/me/${path}${params?.size ? `?${params}` : ""}`;
  const res = await fetch(url, {
    headers: { authorization: `Bearer ${access}` },
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  if (res.status === 401) throw new GoogleGrantError("unauthorized");
  if (res.status === 404 && path === "history") throw new HistoryExpiredError("history id expired");
  if (res.status === 404 && path.startsWith("messages/")) throw new MessageGoneError("message gone");
  if (!res.ok) throw new Error(`Gmail ${path.includes("/") ? "message" : path} failed: ${res.status}`);
  return schema.parse(await res.json());
}

export async function profile(access: string) {
  return get(access, "profile", z.object({ emailAddress: z.string(), historyId: z.string() }));
}

const historySchema = z.object({
  history: z
    .array(z.object({ messagesAdded: z.array(z.object({ message: z.object({ id: z.string() }) })).optional() }))
    .optional(),
  historyId: z.string(),
  nextPageToken: z.string().optional(),
});

/** Ids of the messages added since `startHistoryId`, and the history id to start from next time. */
export async function messagesAddedSince(access: string, startHistoryId: string, max = 500) {
  const ids = new Set<string>();
  let historyId = startHistoryId;
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({ startHistoryId, historyTypes: "messageAdded", maxResults: "500" });
    if (pageToken) params.set("pageToken", pageToken);
    const page = await get(access, "history", historySchema, params);
    for (const h of page.history ?? []) for (const m of h.messagesAdded ?? []) ids.add(m.message.id);
    historyId = page.historyId;
    pageToken = page.nextPageToken;
  } while (pageToken && ids.size < max);
  return { ids: [...ids], historyId };
}

const listSchema = z.object({
  messages: z.array(z.object({ id: z.string() })).optional(),
  nextPageToken: z.string().optional(),
});

/** Ids of messages matching a Gmail search, newest first, at most `max`. */
export async function searchMessages(access: string, q: string, max = 200): Promise<string[]> {
  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({ q, maxResults: String(Math.min(100, max)) });
    if (pageToken) params.set("pageToken", pageToken);
    const page = await get(access, "messages", listSchema, params);
    ids.push(...(page.messages ?? []).map((m) => m.id));
    pageToken = page.nextPageToken;
  } while (pageToken && ids.length < max);
  return ids.slice(0, max);
}

/** A message's sender and labels, without its content; undefined when the message is gone. */
export async function messageSender(access: string, id: string) {
  const params = new URLSearchParams({ format: "metadata", metadataHeaders: "From" });
  const m = await get(
    access,
    `messages/${encodeURIComponent(id)}`,
    z.object({
      labelIds: z.array(z.string()).optional(),
      payload: z.object({ headers: z.array(z.object({ name: z.string(), value: z.string() })).optional() }),
    }),
    params,
  ).catch((e: unknown) => {
    if (e instanceof MessageGoneError) return undefined;
    throw e;
  });
  if (!m) return undefined;
  const from = m.payload.headers?.find((h) => h.name.toLowerCase() === "from")?.value;
  return { from, labels: m.labelIds ?? [] };
}

/** The whole message as RFC 822 bytes; throws `MessageGoneError` when it is gone. */
export async function rawMessage(access: string, id: string): Promise<Uint8Array> {
  const m = await get(
    access,
    `messages/${encodeURIComponent(id)}`,
    z.object({ raw: z.string() }),
    new URLSearchParams({ format: "raw" }),
  );
  return Buffer.from(m.raw, "base64url");
}
