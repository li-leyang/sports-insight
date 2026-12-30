/**
 * schema.org reservations (Google's Gmail markup: https://developers.google.com/workspace/gmail/markup),
 * as JSON-LD or microdata, read into flights and hotel stays. When a sender embeds them they are the most
 * reliable source: explicit fields, explicit cancellation, and times with their UTC offsets.
 */
import type { Extraction, ParsedFlight, ParsedHotel } from "../types";
import { wallClock } from "./dates";
import { airportTimeZone } from "@/lib/airports";
import { airlineCode, airlineName } from "./places";

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const first = (v: unknown): unknown => (Array.isArray(v) ? v[0] : v);
const str = (v: unknown): string | undefined => {
  const x = first(v);
  if (typeof x === "string") return x.trim() || undefined;
  if (typeof x === "number") return String(x);
  return undefined;
};
const obj = (v: unknown): Obj | undefined => {
  const x = first(v);
  return isObj(x) ? x : undefined;
};

function typeOf(o: Obj): string[] {
  const t = o["@type"] ?? o.type;
  const list = Array.isArray(t) ? t : [t];
  return list.filter((x): x is string => typeof x === "string").map((x) => x.replace(/^https?:\/\/schema\.org\//i, ""));
}

/** Every object in the data, through arrays, `@graph` and nested values, so wrapped reservations are found. */
function walk(value: unknown, out: Obj[] = [], depth = 0): Obj[] {
  if (depth > 8) return out;
  if (Array.isArray(value)) value.forEach((v) => walk(v, out, depth + 1));
  else if (isObj(value)) {
    out.push(value);
    for (const v of Object.values(value)) if (typeof v === "object") walk(v, out, depth + 1);
  }
  return out;
}

function isCancelled(o: Obj): boolean {
  const status = str(o.reservationStatus) ?? str(obj(o.reservationStatus)?.["@id"]) ?? "";
  return /cancel/i.test(status);
}

const confirmationOf = (o: Obj) => {
  const v = str(o.reservationNumber) ?? str(o.confirmationNumber) ?? str(o.reservationId);
  return v?.toUpperCase().replace(/\s+/g, "");
};

function airport(v: unknown): string | undefined {
  const o = obj(v);
  const code = str(o?.iataCode) ?? (typeof first(v) === "string" ? str(v) : undefined);
  return code && /^[A-Z]{3}$/i.test(code) ? code.toUpperCase() : (str(o?.name) ?? code);
}

function flight(res: Obj): ParsedFlight | undefined {
  const f = obj(res.reservationFor);
  if (!f) return undefined;
  const airlineObj = obj(f.airline) ?? obj(f.provider) ?? obj(res.provider);
  const number = str(f.flightNumber)?.toUpperCase().replace(/\s+/g, "");
  let code = str(airlineObj?.iataCode)?.toUpperCase() ?? airlineCode(str(airlineObj?.name));
  let digits = number;
  const split = number ? /^([A-Z0-9]{2})(\d{1,4})$/.exec(number) : null;
  if (split && (!code || split[1] === code || /[A-Z]/.test(split[1]))) {
    code = code ?? split[1];
    digits = split[2];
  }
  const from = airport(f.departureAirport);
  const to = airport(f.arrivalAirport);
  const departsRaw = str(f.departureTime) ?? str(res.departureTime);
  const arrivesRaw = str(f.arrivalTime) ?? str(res.arrivalTime);
  const departsAt = departsRaw ? wallClock(departsRaw, airportTimeZone(from)) : undefined;
  if (!departsAt) return undefined;
  const arrivesAt = arrivesRaw ? wallClock(arrivesRaw, airportTimeZone(to)) : undefined;
  return {
    airlineCode: code,
    airline: airlineName(code) ?? str(airlineObj?.name),
    flightNumber: digits ? `${code ?? ""}${digits}` : undefined,
    fromAirport: from,
    toAirport: to,
    departsAt,
    arrivesAt,
    confirmation: confirmationOf(res),
    cancelled: isCancelled(res),
  };
}

function addressOf(v: unknown): { address?: string; city?: string } {
  if (typeof first(v) === "string") return { address: str(v) };
  const a = obj(v);
  if (!a) return {};
  const city = str(a.addressLocality);
  const parts = [str(a.streetAddress), city, [str(a.addressRegion), str(a.postalCode)].filter(Boolean).join(" ")];
  const country = str(a.addressCountry) ?? str(obj(a.addressCountry)?.name);
  if (country && !/^(US|USA|United States)$/i.test(country)) parts.push(country);
  return { address: parts.filter(Boolean).join(", ") || undefined, city };
}

function hotel(res: Obj): ParsedHotel | undefined {
  const h = obj(res.reservationFor);
  const name = str(h?.name);
  const checkIn = str(res.checkinDate) ?? str(res.checkinTime) ?? str(res.checkInDate);
  const checkOut = str(res.checkoutDate) ?? str(res.checkoutTime) ?? str(res.checkOutDate);
  if (!name || !checkIn || !checkOut) return undefined;
  const inDay = wallClock(checkIn)?.slice(0, 10);
  const outDay = wallClock(checkOut)?.slice(0, 10);
  if (!inDay || !outDay || outDay < inDay) return undefined;
  return {
    name,
    ...addressOf(h?.address),
    checkIn: inDay,
    checkOut: outDay,
    confirmation: confirmationOf(res),
    cancelled: isCancelled(res),
  };
}

/** Flights and stays in the given schema.org data (JSON-LD blocks, microdata items or a collector's objects). */
export function fromSchemaOrg(data: unknown[]): Extraction {
  const flights: ParsedFlight[] = [];
  const hotels: ParsedHotel[] = [];
  for (const o of walk(data)) {
    const types = typeOf(o);
    if (types.includes("FlightReservation")) {
      const f = flight(o);
      if (f) flights.push(f);
    } else if (types.includes("LodgingReservation")) {
      const h = hotel(o);
      if (h) hotels.push(h);
    }
  }
  // One reservation per passenger repeats each segment: keep one.
  const seen = new Set<string>();
  const unique = flights.filter((f) => {
    const k = `${f.confirmation}|${f.flightNumber}|${f.departsAt}|${f.fromAirport}`;
    return !seen.has(k) && (seen.add(k), true);
  });
  return { flights: unique, hotels };
}
