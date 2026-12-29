/**
 * Per-brand readers for booking emails without schema.org markup, one per airline and hotel group.
 *
 * Where KDE KItinerary has an extractor for a sender (American, Delta, United, Southwest, Hilton, IHG;
 * https://invent.kde.org/pim/kitinerary, LGPL-2.0-or-later), the layout notes below follow what its scripts
 * describe; the code is written anew for plain text lines, no KItinerary code is used. Alaska, JetBlue,
 * Marriott and Hyatt follow the layouts of their emails as commonly seen and are the least proven: check
 * them against real emails (tests/fixtures/travel-emails/private, see README).
 */
import type { Extraction, ParsedFlight } from "../types";
import { findDate, findTimes } from "./dates";
import { airlineName } from "./places";
import { airportCodes, arrivalDay, codeAfter, segmentsAfterTokens, stay } from "./text";

export interface Brand {
  id: string;
  name: string;
  kind: "flight" | "hotel";
  /** Matches the sender's address. */
  from: RegExp;
  /** Words only this brand's emails use, to recognize one forwarded or pasted without its sender. */
  marks: RegExp;
  read: (lines: string[]) => Extraction;
}

const RECORD_LOCATOR = /^#?\s*([A-Z0-9]{6})\b/;
const HOTEL_NUMBER = /^#?\s*(\d{6,12})\b/;
const LOYALTY = /\b(honors|bonvoy|rewards|world of hyatt|one rewards|\.com|app|program|member)\b/i;

const flights = (list: ParsedFlight[]): Extraction => ({ flights: list, hotels: [], kind: "flight" });

/** American: a day heading, then per flight the departure (code, city, time), "AA 1234", the arrival. */
function american(lines: string[]): Extraction {
  const confirmation = codeAfter(lines, /\b(?:confirmation|record locator)(?: code)?\b:?/i, RECORD_LOCATOR);
  const out: ParsedFlight[] = [];
  lines.forEach((line, i) => {
    const m = /^(AA)\s?(\d{1,4})\b/.exec(line);
    if (!m) return;
    const before = lines.slice(Math.max(0, i - 5), i);
    const nextToken = lines.findIndex((l, j) => j > i && /^(AA)\s?(\d{1,4})\b/.test(l));
    const after = lines.slice(i + 1, nextToken < 0 ? i + 8 : Math.min(nextToken, i + 8));
    const dayLine = lines
      .slice(0, i)
      .reverse()
      .find((l) => findDate(l));
    const day = dayLine && findDate(dayLine);
    const depTime = before.flatMap((l) => findTimes(l)).pop()?.value;
    const arrLine = after.findIndex((l) => findTimes(l).length);
    const arrTime = arrLine >= 0 ? findTimes(after[arrLine])[0].value : undefined;
    if (!day || !depTime) return;
    const departsAt = `${day}T${depTime}`;
    out.push({
      airlineCode: "AA",
      airline: airlineName("AA"),
      flightNumber: `AA${m[2]}`,
      fromAirport: airportCodes(before).pop(),
      toAirport: airportCodes(after.slice(0, arrLine < 0 ? undefined : arrLine + 1))[0],
      departsAt,
      arrivesAt: arrTime ? `${arrivalDay(departsAt, arrTime, false)}T${arrTime}` : undefined,
      confirmation,
    });
  });
  return flights(out);
}

/** Delta: "DELTA 1234" with the departure and arrival times under it; airports also as "LAX-JFK" pairs. */
function delta(lines: string[]): Extraction {
  const confirmation = codeAfter(lines, /\bconfirmation (?:number|#)\b:?/i, RECORD_LOCATOR);
  const list = segmentsAfterTokens(lines, {
    token: /^(?:DELTA|(DL))\s+(\d{1,4})\*?$/i,
    carrier: "DL",
    confirmation,
    span: 6,
  });
  // Delta names airports in the itinerary; their codes are in the baggage table, one "LAX-JFK" per flight.
  const pairs = lines.map((l) => /^([A-Z]{3})-([A-Z]{3})$/.exec(l)).filter((m) => m !== null);
  list.forEach((f, i) => {
    f.fromAirport ??= pairs[i]?.[1];
    f.toAirport ??= pairs[i]?.[2];
  });
  return flights(list);
}

/** United: "Flight 1 of 2 UA1757", then the two dates, two times and two airports "City, ST, US (SFO)". */
function united(lines: string[]): Extraction {
  const confirmation = codeAfter(lines, /\bconfirmation (?:number|code)\b:?/i, RECORD_LOCATOR);
  return flights(
    segmentsAfterTokens(lines, {
      token: /^Flight \d+ of \d+\s+(UA|[A-Z0-9]{2})\s?(\d{1,4})\b/i,
      carrier: "UA",
      confirmation,
      span: 10,
    }),
  );
}

/** Southwest: "Flight 1: Wednesday, 03/03/2027", then "# 1234" and the stops as "LAX 08:00 AM". */
function southwest(lines: string[]): Extraction {
  const confirmation = codeAfter(lines, /\bconfirmation\s*(?:#|number\b):?/i, RECORD_LOCATOR);
  return flights(
    segmentsAfterTokens(lines, { token: /^(?:FLIGHT\s*)?#\s?()(\d{1,4})$/i, carrier: "WN", confirmation, span: 8 }),
  );
}

/** Alaska: "Alaska Airlines 1234" (or "AS 1234"), then each airport "City (SEA)" with its date and time. */
function alaska(lines: string[]): Extraction {
  const confirmation = codeAfter(lines, /\bconfirmation (?:code|number)\b:?/i, RECORD_LOCATOR);
  return flights(
    segmentsAfterTokens(lines, {
      token: /^(?:Flight\s+)?(?:Alaska(?: Airlines)?\s+(?:Flight\s+)?|(AS)\s?)(\d{1,4})\b/i,
      carrier: "AS",
      confirmation,
      span: 10,
    }),
  );
}

/** JetBlue: "JetBlue 123" (or "B6 123"), then the airports, dates and times. */
function jetblue(lines: string[]): Extraction {
  const confirmation = codeAfter(lines, /\b(?:confirmation(?: number| code)?|booking code)\b:?/i, RECORD_LOCATOR);
  return flights(
    segmentsAfterTokens(lines, {
      token: /^(?:Flight\s+)?(?:JetBlue\s+(?:Flight\s+)?#?|(B6)\s?)(\d{1,4})\b/i,
      carrier: "B6",
      confirmation,
      span: 10,
    }),
  );
}

function hotel(lines: string[], name: RegExp, label: RegExp, joinNextLine = false): Extraction {
  const confirmation = codeAfter(lines, label, HOTEL_NUMBER);
  const found = stay(lines, { isName: (l) => name.test(l) && !LOYALTY.test(l), confirmation });
  if (found && joinNextLine) {
    // IHG prints the brand and the hotel's own name on two lines: "Holiday Inn Express & Suites" "Boston Garden".
    const at = lines.findIndex((l) => l.startsWith(found.name));
    const next = lines[at + 1];
    if (next && next.length < 50 && !/[:\d]/.test(next) && !findDate(next)) found.name = `${found.name} ${next}`;
  }
  return { flights: [], hotels: found ? [found] : [], kind: "hotel" };
}

const MARRIOTT =
  /\b(Marriott|Courtyard|Residence Inn|Westin|Sheraton|Ritz-Carlton|St\. Regis|Renaissance|Aloft|Element|Fairfield|SpringHill|Four Points|M[ée]ridien|AC Hotel|Moxy|Autograph Collection|Tribute Portfolio|Gaylord|Delta Hotels|Luxury Collection|EDITION|W Hotel|TownePlace|JW)\b/;
const HILTON =
  /\b(Hilton|DoubleTree|Embassy Suites|Hampton|Homewood Suites|Home2 Suites|Conrad|Waldorf|Canopy|Curio|Tapestry|Tru by Hilton|Signia|LXR|Motto|Spark|Tempo)\b/;
const HYATT =
  /\b(Hyatt|Andaz|Thompson|Alila|Caption by Hyatt|Destination by Hyatt|Joie de Vivre|Miraval|Dream Hotel)\b/;
const IHG =
  /\b(Holiday Inn|InterContinental|Crowne Plaza|Kimpton|Hotel Indigo|Staybridge Suites|Candlewood Suites|avid hotel|EVEN Hotel|voco|Regent|Six Senses|Vignette|Garner|Atwell Suites)\b/i;

export const BRANDS: Brand[] = [
  {
    id: "american",
    name: "American Airlines",
    kind: "flight",
    from: /[@.]aa\.com\b/i,
    marks: /\bAAdvantage\b|\baa\.com\b/i,
    read: american,
  },
  {
    id: "delta",
    name: "Delta",
    kind: "flight",
    from: /[@.]delta\.com\b/i,
    marks: /\bSkyMiles\b|\bdelta\.com\b/i,
    read: delta,
  },
  {
    id: "united",
    name: "United",
    kind: "flight",
    from: /[@.]united\.com\b/i,
    marks: /\bMileagePlus\b|\bunited\.com\b/i,
    read: united,
  },
  {
    id: "southwest",
    name: "Southwest",
    kind: "flight",
    from: /[@.]southwest\.com\b/i,
    marks: /\bRapid Rewards\b|\bsouthwest\.com\b/i,
    read: southwest,
  },
  {
    id: "alaska",
    name: "Alaska Airlines",
    kind: "flight",
    from: /[@.]alaskaair\.com\b/i,
    marks: /\bAtmos Rewards\b|\bMileage Plan\b|\balaskaair\.com\b/i,
    read: alaska,
  },
  {
    id: "jetblue",
    name: "JetBlue",
    kind: "flight",
    from: /[@.]jetblue\.com\b/i,
    marks: /\bTrueBlue\b|\bjetblue\.com\b/i,
    read: jetblue,
  },
  {
    id: "marriott",
    name: "Marriott",
    kind: "hotel",
    from: /[@.](?:email-)?marriott\.com\b/i,
    marks: /\bBonvoy\b|\bmarriott\.com\b/i,
    read: (lines) => hotel(lines, MARRIOTT, /\bconfirmation(?: number| #)?\b:?/i),
  },
  {
    id: "hilton",
    name: "Hilton",
    kind: "hotel",
    from: /[@.]hilton\.com\b/i,
    marks: /\bHilton Honors\b|\bhilton\.com\b/i,
    read: (lines) => hotel(lines, HILTON, /\bconfirmation(?: number| #)?\b:?/i),
  },
  {
    id: "hyatt",
    name: "Hyatt",
    kind: "hotel",
    from: /[@.]hyatt\.com\b/i,
    marks: /\bWorld of Hyatt\b|\bhyatt\.com\b/i,
    read: (lines) => hotel(lines, HYATT, /\bconfirmation(?: number| #)?\b:?/i),
  },
  {
    id: "ihg",
    name: "IHG",
    kind: "hotel",
    from: /[@.]ihg\.com\b/i,
    marks: /\bIHG One Rewards\b|\bihg\.com\b/i,
    read: (lines) => hotel(lines, IHG, /\bconfirmation(?: number| #)?\b:?/i, true),
  },
];

/** The brand that sent the email: by its sender, else (forwarded or pasted) by the brand words it uses most. */
export function brandOf(from: string | undefined, text: string): Brand | undefined {
  const bySender = from ? BRANDS.find((b) => b.from.test(from)) : undefined;
  if (bySender) return bySender;
  let best: Brand | undefined;
  let most = 0;
  for (const b of BRANDS) {
    const n = text.match(new RegExp(b.marks.source, "gi"))?.length ?? 0;
    if (n > most) [best, most] = [b, n];
  }
  return best;
}

/** Gmail search for these senders, used by the Gmail sync. */
export const SENDER_QUERY =
  "from:(aa.com OR delta.com OR united.com OR southwest.com OR alaskaair.com OR jetblue.com OR marriott.com OR email-marriott.com OR hilton.com OR hyatt.com OR ihg.com)";
