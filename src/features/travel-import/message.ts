/** Turns what collectors have (a raw RFC 822 email, or pasted text) into an InboundMessage. */
import PostalMime, { type Address } from "postal-mime";
import type { InboundMessage } from "./types";

/** Longest HTML and text kept (the database's limits are a bit above). */
const MAX_HTML = 1_900_000;
const MAX_TEXT = 900_000;

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function formatAddress(a?: Address): string | undefined {
  if (!a) return undefined;
  if ("address" in a && a.address) return a.name ? `${a.name} <${a.address}>` : a.address;
  return a.name || undefined;
}

/** A raw email (an .eml file, or Gmail's `format=raw`). */
export async function fromRawEmail(
  raw: string | ArrayBuffer | Uint8Array,
  collector: InboundMessage["collector"],
  collectorRef?: string,
): Promise<InboundMessage> {
  const email = await PostalMime.parse(raw);
  const date = email.date && !Number.isNaN(Date.parse(email.date)) ? new Date(email.date).toISOString() : undefined;
  const html = email.html?.slice(0, MAX_HTML);
  const text = email.text?.slice(0, MAX_TEXT);
  const messageId =
    email.messageId?.trim().slice(0, 500) ||
    `sha256:${await sha256([formatAddress(email.from), date, email.subject, text ?? html].join("\n"))}`;
  return {
    messageId,
    collector,
    collectorRef,
    from: formatAddress(email.from),
    subject: email.subject,
    sentAt: date,
    html,
    text,
  };
}

/** Text pasted from an email. The same text pasted twice is the same message. */
export async function fromPastedText(text: string): Promise<InboundMessage> {
  const body = text.slice(0, MAX_TEXT);
  const subject = /^Subject:\s*(.+)$/im.exec(body)?.[1]?.trim();
  const from = /^From:\s*(.+)$/im.exec(body)?.[1]?.trim();
  const dateLine = /^(?:Date|Sent):\s*(.+)$/im.exec(body)?.[1];
  const sentAt = dateLine && !Number.isNaN(Date.parse(dateLine)) ? new Date(dateLine).toISOString() : undefined;
  // Pasted HTML (some mail apps copy it) is read as HTML.
  const isHtml = /<\/(?:td|div|p|table)>/i.test(body);
  return {
    messageId: `paste:${await sha256(body.trim())}`,
    collector: "paste",
    from,
    subject,
    sentAt,
    html: isHtml ? body : undefined,
    text: isHtml ? undefined : body,
  };
}

/** The message as the database functions take it. */
export function messageRow(m: InboundMessage) {
  return {
    message_id: m.messageId,
    collector: m.collector,
    collector_ref: m.collectorRef ?? null,
    from_address: m.from ?? null,
    subject: m.subject ?? null,
    sent_at: m.sentAt ?? null,
    html: m.html ?? null,
    text_body: m.text ?? null,
    structured: m.structured ?? null,
  };
}
