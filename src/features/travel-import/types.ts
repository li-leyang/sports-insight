/** A message handed over by a collector (Gmail sync, an uploaded .eml file, pasted text). */
export interface InboundMessage {
  /** The Message-ID header, or a stand-in that is the same each time the same message arrives. */
  messageId: string;
  collector: "gmail" | "upload" | "paste";
  /** The collector's own id, e.g. Gmail's message id. */
  collectorRef?: string;
  /** The From header as written, e.g. `United Airlines <unitedairlines@united.com>`. */
  from?: string;
  subject?: string;
  /** The Date header, ISO 8601. Orders emails about the same booking. */
  sentAt?: string;
  html?: string;
  text?: string;
  /** schema.org reservations a collector already has as data (JSON-LD objects). */
  structured?: unknown[];
}

/** A flight segment as read from an email. Times are local wall-clock at each airport, `YYYY-MM-DDTHH:mm`. */
export interface ParsedFlight {
  airlineCode?: string;
  airline?: string;
  /** Carrier code and number, e.g. "UA1234". */
  flightNumber?: string;
  fromAirport?: string;
  toAirport?: string;
  departsAt: string;
  arrivesAt?: string;
  confirmation?: string;
  cancelled?: boolean;
}

export interface ParsedHotel {
  name: string;
  address?: string;
  city?: string;
  checkIn: string;
  checkOut: string;
  confirmation?: string;
  cancelled?: boolean;
}

/** What one parser read from a message. */
export interface Extraction {
  flights: ParsedFlight[];
  hotels: ParsedHotel[];
  /** The whole email is a cancellation (of everything it names, or of its booking when it names nothing). */
  cancelled?: boolean;
  /** The confirmation code when a cancellation names no segments. */
  confirmation?: string;
  kind?: "flight" | "hotel";
}

export type ImportStatus = "imported" | "unchanged" | "needs_review" | "not_travel" | "ignored";

/** What the database function writes (see supabase/migrations/0012_travel_import.sql). */
export interface ImportPayload {
  parser: string;
  trip: { name: string; city?: string } | null;
  bookings: {
    key: string | null;
    confirmation?: string;
    cancelled: boolean;
    flights: {
      match_key: string;
      airline: string | null;
      flight_number: string | null;
      from_airport: string | null;
      to_airport: string | null;
      departs_at: string;
      arrives_at: string | null;
      confirmation: string | null;
      cancelled: boolean;
    }[];
    hotels: {
      match_key: string;
      name: string;
      address: string | null;
      check_in: string;
      check_out: string;
      confirmation: string | null;
      cancelled: boolean;
    }[];
  }[];
}

export interface ParseOutcome {
  status: Extract<ImportStatus, "imported" | "needs_review" | "not_travel">;
  /** Which parser read it: "markup" (schema.org), a brand id, or "none". */
  parser: string;
  brand?: string;
  payload: ImportPayload;
}

/** One line of an import's summary, as the database function writes it. */
export interface ImportItem {
  type: "flight" | "hotel" | "booking";
  label: string | null;
  day?: string;
  action: "added" | "updated" | "cancelled" | "unchanged" | "kept" | "outdated" | "not_found";
  trip_id?: string | null;
}

/** An entry of the import log. */
export interface ImportLogEntry {
  id: string;
  collector: InboundMessage["collector"];
  from?: string;
  subject?: string;
  sentAt?: string;
  receivedAt: string;
  status: ImportStatus;
  parser?: string;
  items: ImportItem[];
  /** Whether the email itself is still kept, so it can be read again (see EMAIL_BODY_DAYS). */
  bodyKept: boolean;
}

/**
 * Days an imported email's body (HTML, text, markup) is kept before a daily job clears it, keeping the
 * flights, hotels and log line it made (supabase/migrations/0014_travel_email_retention.sql, the privacy policy).
 */
export const EMAIL_BODY_DAYS = 90;
