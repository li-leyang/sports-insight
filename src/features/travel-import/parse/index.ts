/**
 * Reads a booking email into what the database writes (see supabase/migrations/0012_travel_import.sql),
 * in layers: schema.org markup first (most reliable), then the sender's own layout (brands.ts).
 * Pure: no network and no clock, so every collector and every test gets the same answer for the same email.
 */
import type { Extraction, ImportPayload, InboundMessage, ParseOutcome, ParsedFlight, ParsedHotel } from "../types";
import { BRANDS, brandOf, type Brand } from "./brands";
import { extractJsonLd, extractMicrodata, htmlToLines, textToLines } from "./html";
import { airportCity } from "./places";
import { fromSchemaOrg } from "./schema-org";
import { codeAfter } from "./text";

/** "LAX 08:00" with "AM" in the next cell reads as one line. */
function joinMeridiems(lines: string[]): string[] {
  const out: string[] = [];
  for (const line of lines) {
    if (/^(a\.?m\.?|p\.?m\.?)$/i.test(line) && out.length) out[out.length - 1] += ` ${line}`;
    else out.push(line);
  }
  return out;
}

export function messageLines(message: Pick<InboundMessage, "html" | "text">): string[] {
  const fromHtml = message.html ? htmlToLines(message.html) : [];
  const fromText = message.text ? textToLines(message.text) : [];
  // Some emails' HTML is just images and a link; their text part then has the itinerary.
  return joinMeridiems(fromHtml.length >= fromText.length / 2 ? fromHtml : fromText);
}

const CANCEL_SUBJECT = /\bcancel+(?:ed|ation)\b/i;
const NOT_CANCEL = /\b(?:policy|policies|insurance|protection|free cancel)/i;
const CANCEL_HEADLINE =
  /\b(?:has|have) been cancel+ed\b|\b(?:reservation|trip|flight|booking|stay) (?:is|was) (?:now )?cancel+ed\b|\bcancel+ation (?:confirmation|number|code|#)|\bcancel+ed (?:reservation|trip|flight|booking|stay)\b|\b(?:reservation|trip|flight) cancel+ation\b/i;

/** A cancellation says so in its subject or headline; the fine print of any booking mentions cancelling too. */
export function isCancellation(subject: string | undefined, lines: string[]): boolean {
  if (subject && CANCEL_SUBJECT.test(subject) && !NOT_CANCEL.test(subject)) return true;
  return lines.slice(0, 15).some((l) => CANCEL_HEADLINE.test(l) && !NOT_CANCEL.test(l) && !/\bif\b/i.test(l));
}

const BOOKING_WORDS =
  /\b(?:confirmation|itinerary|reservation|record locator|e-?ticket|booking|check-in|check in|trip receipt)\b/gi;

function looksLikeBooking(subject: string | undefined, lines: string[]): boolean {
  if (subject && new RegExp(BOOKING_WORDS.source, "i").test(subject)) return true;
  return (lines.join("\n").match(BOOKING_WORDS)?.length ?? 0) >= 3;
}

/** A forwarded email's original sender ("From: United <...>" in its text). */
function forwardedFrom(lines: string[]): string | undefined {
  return lines.find((l) => /^From:\s*\S/.test(l))?.replace(/^From:\s*/, "");
}

const flightKey = (f: ParsedFlight) =>
  [f.flightNumber ?? `${f.fromAirport ?? ""}${f.toAirport ?? ""}`, f.departsAt.slice(0, 10)].join(":");

/** Where the trip goes: a hotel's city, else the airport where she stays longest between flights. */
function tripOf(flights: ParsedFlight[], hotels: ParsedHotel[]): ImportPayload["trip"] {
  const live = flights.filter((f) => !f.cancelled).sort((a, b) => a.departsAt.localeCompare(b.departsAt));
  const stays = hotels.filter((h) => !h.cancelled);
  const hotelCity = stays.find((h) => h.city)?.city;
  if (hotelCity) return { name: hotelCity, city: hotelCity };
  if (live.length) {
    let at = live.length - 1;
    let longest = -1;
    for (let i = 0; i + 1 < live.length; i++) {
      const gap = Date.parse(live[i + 1].departsAt) - Date.parse(live[i].arrivesAt ?? live[i].departsAt);
      if (gap > longest) [longest, at] = [gap, i];
    }
    const code = live[at].toAirport;
    const city = airportCity(code);
    if (city || code) return { name: city ?? `Trip to ${code}`, city };
  }
  return stays[0] ? { name: stays[0].name } : null;
}

const upper = (v?: string) => v?.toUpperCase().replace(/\s+/g, "").slice(0, 40) || undefined;

/** Groups what was read by booking (confirmation code) into the database function's shape. */
export function toPayload(
  parser: string,
  extraction: Extraction,
  cancelled: boolean,
  kind?: Brand["kind"],
): ImportPayload {
  const bookings = new Map<string, ImportPayload["bookings"][number]>();
  const booking = (prefix: "flight" | "hotel", confirmation?: string) => {
    const key = confirmation ? `${prefix}:${confirmation}` : `${prefix}:-`;
    let b = bookings.get(key);
    if (!b) {
      b = { key: confirmation ? key : null, confirmation, cancelled: false, flights: [], hotels: [] };
      bookings.set(key, b);
    }
    return b;
  };
  for (const f of extraction.flights) {
    const confirmation = upper(f.confirmation ?? extraction.confirmation);
    const b = booking("flight", confirmation);
    const match_key = `flight:${confirmation ?? "-"}:${flightKey(f)}`;
    if (b.flights.some((x) => x.match_key === match_key)) continue;
    b.flights.push({
      match_key,
      airline: f.airline?.slice(0, 80) ?? null,
      flight_number: f.flightNumber?.slice(0, 20) ?? null,
      from_airport: f.fromAirport?.slice(0, 80) ?? null,
      to_airport: f.toAirport?.slice(0, 80) ?? null,
      departs_at: f.departsAt,
      arrives_at: f.arrivesAt ?? null,
      confirmation: confirmation ?? null,
      cancelled: cancelled || !!f.cancelled,
    });
  }
  for (const h of extraction.hotels) {
    const confirmation = upper(h.confirmation ?? extraction.confirmation);
    const b = booking("hotel", confirmation);
    const match_key = confirmation ? `hotel:${confirmation}` : `hotel:-:${h.name.toLowerCase()}:${h.checkIn}`;
    if (b.hotels.some((x) => x.match_key === match_key)) continue;
    b.hotels.push({
      match_key,
      name: h.name.slice(0, 200),
      address: h.address?.slice(0, 300) ?? null,
      check_in: h.checkIn,
      check_out: h.checkOut,
      confirmation: confirmation ?? null,
      cancelled: cancelled || !!h.cancelled,
    });
  }
  // A cancellation that names its booking but none of its segments cancels the whole booking.
  const code = upper(extraction.confirmation);
  if (cancelled && code && bookings.size === 0) booking(kind ?? extraction.kind ?? "flight", code);
  for (const b of bookings.values()) {
    const items = [...b.flights, ...b.hotels];
    if (cancelled || (items.length > 0 && items.every((i) => i.cancelled))) b.cancelled = cancelled || b.key !== null;
  }
  return { parser, trip: tripOf(extraction.flights, extraction.hotels), bookings: [...bookings.values()] };
}

const GENERIC_CODE_LABEL = /\b(?:confirmation|record locator|reservation)(?: number| code| #)?\b:?/i;

export function parseMessage(message: InboundMessage): ParseOutcome {
  const lines = messageLines(message);
  const text = lines.join("\n");
  const markup = [
    ...(message.structured ?? []),
    ...(message.html ? [...extractJsonLd(message.html), ...extractMicrodata(message.html)] : []),
  ];
  const brand = brandOf(message.from, text) ?? brandOf(forwardedFrom(lines), text);
  const cancelled = isCancellation(message.subject, lines);

  let parser = "none";
  let extraction: Extraction = { flights: [], hotels: [] };
  const fromMarkup = markup.length ? fromSchemaOrg(markup) : undefined;
  if (fromMarkup && (fromMarkup.flights.length || fromMarkup.hotels.length)) {
    parser = "markup";
    extraction = fromMarkup;
  } else if (brand) {
    const read = brand.read(lines);
    if (read.flights.length || read.hotels.length) [parser, extraction] = [brand.id, read];
  }

  if (cancelled && !extraction.flights.length && !extraction.hotels.length) {
    const code =
      brand?.kind === "hotel"
        ? codeAfter(lines, GENERIC_CODE_LABEL, /^#?\s*(\d{6,12})\b/)
        : codeAfter(lines, GENERIC_CODE_LABEL, /^#?\s*([A-Z0-9]{6})\b/);
    if (code) [parser, extraction] = [brand?.id ?? "cancellation", { flights: [], hotels: [], confirmation: code }];
  }

  const payload = toPayload(parser, extraction, cancelled, brand?.kind);
  const status = payload.bookings.length
    ? "imported"
    : looksLikeBooking(message.subject, lines) || (brand && cancelled)
      ? "needs_review"
      : "not_travel";
  return { status, parser, brand: brand?.id, payload };
}

export { BRANDS };
