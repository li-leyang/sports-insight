/**
 * Reading bookings from an email's text when it has no schema.org markup. The brand parsers
 * (brands.ts) describe where each sender puts things; these helpers do the reading.
 */
import type { ParsedFlight, ParsedHotel } from "../types";
import { addDays, findDate, findDates, findTimes } from "./dates";
import { airlineName } from "./places";

/** A confirmation code after a label, on the same line or the next one ("Confirmation code: ABC123"). */
export function codeAfter(lines: string[], label: RegExp, code = /^#?\s*([A-Z0-9]{5,12})\b/): string | undefined {
  // Upper case as printed, and a digit or six letters (an airline record locator), so words never pass.
  const read = (text: string) => {
    const m = code.exec(text.replace(/^(?:[\s:#-]|is\b)+/i, ""));
    return m && (/\d/.test(m[1]) || m[1].length === 6) ? m[1] : undefined;
  };
  for (let i = 0; i < lines.length; i++) {
    const m = label.exec(lines[i]);
    if (!m) continue;
    const found =
      read(lines[i].slice(m.index + m[0].length)) ??
      lines
        .slice(i + 1, i + 3)
        .map(read)
        .find(Boolean);
    if (found) return found;
  }
  return undefined;
}

const CODE_IN_PARENS = /\(([A-Z]{3})\)/g;
const BARE_CODE = /^([A-Z]{3})$/;
const CODE_THEN_TIME = /^([A-Z]{3})\s+\d{1,2}:\d{2}/;
const CODE_PAIR = /\b([A-Z]{3})\s*(?:-|→|to)\s*([A-Z]{3})\b/;

/** Airport codes in reading order: "(SFO)", a cell that is just "SFO", "SFO 08:05" or "SFO-EWR". */
export function airportCodes(lines: string[]): string[] {
  const codes: string[] = [];
  for (const line of lines) {
    const inParens = [...line.matchAll(CODE_IN_PARENS)].map((m) => m[1]);
    if (inParens.length) codes.push(...inParens);
    else if (BARE_CODE.test(line)) codes.push(line);
    else if (CODE_THEN_TIME.test(line)) codes.push(CODE_THEN_TIME.exec(line)![1]);
    else {
      const pair = CODE_PAIR.exec(line);
      if (pair) codes.push(pair[1], pair[2]);
    }
  }
  return codes;
}

/** The arrival's date when only its time is printed: the same day, or the next when it lands overnight. */
export function arrivalDay(departs: string, arrivalTime: string, nextDayMarked: boolean): string {
  const day = departs.slice(0, 10);
  if (nextDayMarked) return addDays(day, 1);
  const [dh, dm] = departs.slice(11, 16).split(":").map(Number);
  const [ah, am] = arrivalTime.split(":").map(Number);
  // Local clocks: a short flight west can land "before" it left, but never by more than a few hours.
  return dh * 60 + dm - (ah * 60 + am) > 180 ? addDays(day, 1) : day;
}

const NEXT_DAY = /\+\s?1\b|next day|arrives? (?:the )?following day/i;

export interface SegmentOptions {
  /** Finds a segment's flight number; group 1 the carrier code (optional), group 2 the number. */
  token: RegExp;
  /** The carrier when the token has no code (e.g. Southwest's "Flight # 1234"). */
  carrier: string;
  confirmation?: string;
  /** Lines a segment can span after its token. */
  span?: number;
}

/**
 * Segments laid out one after another, each starting at its flight number with its airports, dates and
 * times below it (in departure, arrival order) until the next flight number. A date printed above the
 * flight number (a day heading) counts too.
 */
export function segmentsAfterTokens(lines: string[], opts: SegmentOptions): ParsedFlight[] {
  const starts: { i: number; code: string; number: string }[] = [];
  lines.forEach((line, i) => {
    const m = opts.token.exec(line);
    if (m) starts.push({ i, code: (m[1] || opts.carrier).toUpperCase(), number: m[2] });
  });
  const flights: ParsedFlight[] = [];
  starts.forEach((s, k) => {
    const end = Math.min(starts[k + 1]?.i ?? lines.length, s.i + (opts.span ?? 16));
    const block = lines.slice(s.i, end);
    // The token line itself may hold a date ("Flight 1: Wed, Mar 3, 2027"); a day heading above counts too.
    const heading = lines
      .slice(Math.max(0, (starts[k - 1]?.i ?? -1) + 1, s.i - 6), s.i)
      .reverse()
      .map((l) => findDate(l))
      .find(Boolean);
    const times = block.flatMap((l) => findTimes(l).map((t) => t.value));
    // Dates count up to the arrival time's line: a later one is the next flight's day heading.
    const arrivalLine = block.findIndex((l, j) => block.slice(0, j + 1).flatMap((x) => findTimes(x)).length >= 2);
    const dates = findDates(block.slice(0, arrivalLine < 0 ? undefined : arrivalLine + 1).join("\n")).map(
      (d) => d.value,
    );
    const depDay = dates[0] ?? heading;
    const codes = airportCodes(block).filter((c) => c !== s.code);
    if (!depDay || !times[0]) return;
    const departsAt = `${depDay}T${times[0]}`;
    const arrivesAt = times[1]
      ? `${dates[1] ?? arrivalDay(departsAt, times[1], NEXT_DAY.test(block.join(" ")))}T${times[1]}`
      : undefined;
    flights.push({
      airlineCode: s.code,
      airline: airlineName(s.code),
      flightNumber: `${s.code}${s.number}`,
      fromAirport: codes[0],
      toAirport: codes[1],
      departsAt,
      arrivesAt,
      confirmation: opts.confirmation,
    });
  });
  return flights;
}

export interface StayOptions {
  /** Whether a line is the hotel's name (e.g. names one of the group's brands). */
  isName: (line: string) => boolean;
  confirmation?: string;
}

const CHECK_IN = /\b(?:check[- ]?in|arrival|arrive|arriving)\b(?: date)?/i;
const CHECK_OUT = /\b(?:check[- ]?out|departure|depart|departing)\b(?: date)?/i;
const STREET = /^\d{1,6}[A-Z]?\s+\S+.*|.*,\s*[A-Z]{2}\s+\d{5}(?:-\d{4})?\b.*/;
const SENTENCE = /\b(thank|you|your|we |our |please|look forward|welcome|reservation|stay with)\b/i;

/** The date printed after a label, on its line or one of the next two. */
function dateAfter(lines: string[], label: RegExp): string | undefined {
  for (let i = 0; i < lines.length; i++) {
    const m = label.exec(lines[i]);
    if (!m) continue;
    for (const line of [lines[i].slice(m.index + m[0].length), ...lines.slice(i + 1, i + 3)]) {
      const d = findDate(line);
      if (d) return d;
    }
  }
  return undefined;
}

/** A hotel stay: its name (brand-specific), address, check-in and check-out dates. */
export function stay(lines: string[], opts: StayOptions): ParsedHotel | undefined {
  const at = lines.findIndex((l) => opts.isName(l) && l.length <= 90 && !SENTENCE.test(l));
  if (at < 0) return undefined;
  const name = lines[at].replace(/\s*[|·•].*$/, "").trim();
  let checkIn = dateAfter(lines, CHECK_IN);
  let checkOut = dateAfter(lines, CHECK_OUT);
  if (!checkIn || !checkOut || checkOut <= checkIn) {
    // "Mar 5, 2027 - Mar 8, 2027", or a Dates heading with the two dates under it.
    const ranged = lines
      .map((l, i) => findDates([l, lines[i + 1] ?? "", lines[i + 2] ?? ""].join("\n")))
      .find((d) => d.length >= 2 && d[1].value > d[0].value);
    if (ranged) [checkIn, checkOut] = [ranged[0].value, ranged[1].value];
  }
  if (!checkIn || !checkOut || checkOut <= checkIn) return undefined;
  const addressLines: string[] = [];
  for (const line of lines.slice(at + 1, at + 6)) {
    if (findDate(line) || /^(tel|phone|front desk|\+?\d[\d\s().-]{8,}$)/i.test(line) || SENTENCE.test(line)) break;
    if (STREET.test(line) || (addressLines.length > 0 && /,/.test(line))) addressLines.push(line);
    else if (addressLines.length) break;
  }
  const address = addressLines.join(", ") || undefined;
  const city = address ? /([A-Za-z .'-]+),\s*[A-Z]{2}\s+\d{5}/.exec(address)?.[1].split(",").pop()?.trim() : undefined;
  return { name, address, city, checkIn, checkOut, confirmation: opts.confirmation };
}
