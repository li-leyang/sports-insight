import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { fromPastedText, fromRawEmail } from "@/features/travel-import/message";
import { findDates, findTimes, wallClock } from "@/features/travel-import/parse/dates";
import { extractMicrodata, htmlToLines } from "@/features/travel-import/parse/html";
import { isCancellation, parseMessage } from "@/features/travel-import/parse";
import type { InboundMessage, ParseOutcome } from "@/features/travel-import/types";

const dir = "tests/fixtures/travel-emails";
const load = (name: string) => fromRawEmail(readFileSync(`${dir}/${name}`), "upload");
const parse = async (name: string) => parseMessage(await load(name));

/** The flights of an outcome as "UA1757 SFO-EWR 2027-03-05T08:05 > 2027-03-05T16:42". */
const flights = (o: ParseOutcome) =>
  o.payload.bookings.flatMap((b) =>
    b.flights.map((f) => `${f.flight_number} ${f.from_airport}-${f.to_airport} ${f.departs_at} > ${f.arrives_at}`),
  );
const hotels = (o: ParseOutcome) =>
  o.payload.bookings.flatMap((b) => b.hotels.map((h) => `${h.name} | ${h.address} | ${h.check_in} > ${h.check_out}`));

/** The same email with its schema.org markup taken out, to test the brand's own reader. */
function withoutMarkup(m: InboundMessage): InboundMessage {
  return {
    ...m,
    html: m.html
      ?.replace(/<script\b[^>]*ld\+json[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/\s(itemscope|itemtype="[^"]*"|itemprop="[^"]*")/g, ""),
  };
}

describe("airline emails", () => {
  test("United: both flights, the record locator and the destination", async () => {
    const o = await parse("united-booking.eml");
    expect(o).toMatchObject({ status: "imported", parser: "united", brand: "united" });
    expect(flights(o)).toEqual([
      "UA1757 SFO-EWR 2027-03-05T08:05 > 2027-03-05T16:42",
      "UA2280 EWR-SFO 2027-03-08T18:30 > 2027-03-08T22:01",
    ]);
    expect(o.payload.bookings).toHaveLength(1);
    expect(o.payload.bookings[0]).toMatchObject({ key: "flight:N7QX2B", cancelled: false });
    expect(o.payload.bookings[0].flights[0]).toMatchObject({
      airline: "United",
      confirmation: "N7QX2B",
      match_key: "flight:N7QX2B:UA1757:2027-03-05",
    });
    expect(o.payload.trip).toEqual({ name: "New York", city: "New York" });
  });

  test("American: day headings, departures above the flight number, an overnight arrival", async () => {
    const o = await parse("american-booking.eml");
    expect(o.parser).toBe("american");
    expect(flights(o)).toEqual([
      "AA2410 DFW-LAX 2027-03-03T07:15 > 2027-03-03T08:40",
      "AA2411 LAX-DFW 2027-03-07T22:50 > 2027-03-08T03:52",
    ]);
    expect(o.payload.bookings[0].key).toBe("flight:KXLMNO");
    expect(o.payload.trip?.city).toBe("Los Angeles");
  });

  test("Delta: city names in the itinerary, airport codes from the baggage table", async () => {
    const o = await parse("delta-booking.eml");
    expect(flights(o)).toEqual([
      "DL1123 ATL-BOS 2027-03-10T09:20 > 2027-03-10T11:58",
      "DL1408 BOS-ATL 2027-03-13T17:45 > 2027-03-13T20:52",
    ]);
    expect(o.payload.bookings[0].key).toBe("flight:GH7K2P");
  });

  test("Southwest: flight numbers without a carrier code, AM and PM in their own cells", async () => {
    const o = await parse("southwest-booking.eml");
    expect(flights(o)).toEqual([
      "WN1873 LAX-OAK 2027-03-12T08:00 > 2027-03-12T09:25",
      "WN2210 OAK-LAX 2027-03-14T18:10 > 2027-03-14T19:35",
    ]);
    expect(o.payload.bookings[0].key).toBe("flight:WN4RTY");
    expect(o.payload.bookings[0].flights[0].airline).toBe("Southwest");
  });

  test("Alaska", async () => {
    const o = await parse("alaska-booking.eml");
    expect(flights(o)).toEqual([
      "AS1350 SEA-PDX 2027-03-15T07:00 > 2027-03-15T07:58",
      "AS1361 PDX-SEA 2027-03-17T20:15 > 2027-03-17T21:12",
    ]);
    expect(o.payload.trip?.city).toBe("Portland");
  });

  test("JetBlue: schema.org markup first, UTC times moved to the airport's local time", async () => {
    const o = await parse("jetblue-booking.eml");
    expect(o.parser).toBe("markup");
    expect(flights(o)).toEqual([
      "B6623 JFK-MIA 2027-03-20T08:30 > 2027-03-20T11:45",
      "B61124 MIA-JFK 2027-03-23T18:05 > 2027-03-23T21:10",
    ]);
    // Without the markup, JetBlue's own layout reads the same.
    const plain = parseMessage(withoutMarkup(await load("jetblue-booking.eml")));
    expect(plain.parser).toBe("jetblue");
    expect(flights(plain)).toEqual(flights(o));
    expect(plain.payload.bookings[0].key).toBe("flight:TBLUEX");
  });

  test("a schedule change lists the booking's new segments", async () => {
    const o = await parse("united-change.eml");
    expect(o.status).toBe("imported");
    expect(flights(o)).toEqual([
      "UA1757 SFO-EWR 2027-03-05T08:05 > 2027-03-05T16:42",
      "UA1144 EWR-SFO 2027-03-09T07:15 > 2027-03-09T10:38",
    ]);
    expect(o.payload.bookings[0].cancelled).toBe(false);
  });

  test("a cancellation names its booking, which is then cancelled as a whole", async () => {
    const o = await parse("united-cancel.eml");
    expect(o.status).toBe("imported");
    expect(o.payload.bookings).toEqual([
      { key: "flight:N7QX2B", confirmation: "N7QX2B", cancelled: true, flights: [], hotels: [] },
    ]);
  });

  test("a newsletter from an airline is not a booking", async () => {
    const o = await parse("united-newsletter.eml");
    expect(o).toMatchObject({ status: "not_travel", parser: "none", brand: "united" });
    expect(o.payload.bookings).toEqual([]);
  });
});

describe("hotel emails", () => {
  test("Marriott: schema.org markup, and the same from its own layout", async () => {
    const o = await parse("marriott-booking.eml");
    expect(o.parser).toBe("markup");
    expect(hotels(o)).toEqual([
      "Boston Marriott Copley Place | 110 Huntington Avenue, Boston, MA 02116 | 2027-03-10 > 2027-03-13",
    ]);
    expect(o.payload.bookings[0].key).toBe("hotel:83920174");
    expect(o.payload.trip).toEqual({ name: "Boston", city: "Boston" });
    const plain = parseMessage(withoutMarkup(await load("marriott-booking.eml")));
    expect(plain.parser).toBe("marriott");
    expect(hotels(plain)).toEqual(hotels(o));
    // "Cancellation policy" in a booking is not a cancellation.
    expect(o.payload.bookings[0].cancelled).toBe(false);
  });

  test("Marriott cancellation: the confirmation number, not the cancellation number", async () => {
    const o = await parse("marriott-cancel.eml");
    expect(o.payload.bookings).toHaveLength(1);
    expect(o.payload.bookings[0]).toMatchObject({ key: "hotel:83920174", cancelled: true });
  });

  test("Hilton: the number with a #, and the dates as a range", async () => {
    const o = await parse("hilton-booking.eml");
    expect(o.parser).toBe("hilton");
    expect(hotels(o)).toEqual([
      "Hilton Chicago | 720 South Michigan Avenue, Chicago, IL 60605 | 2027-03-18 > 2027-03-21",
    ]);
    expect(o.payload.bookings[0].key).toBe("hotel:3291847261");
    expect(o.payload.trip?.city).toBe("Chicago");
  });

  test("Hyatt: microdata, and the same from its own layout", async () => {
    const o = await parse("hyatt-booking.eml");
    expect(o.parser).toBe("markup");
    expect(hotels(o)).toEqual(["Grand Hyatt Seattle | 721 Pine Street, Seattle, WA 98101 | 2027-03-15 > 2027-03-17"]);
    const plain = parseMessage(withoutMarkup(await load("hyatt-booking.eml")));
    expect(plain.parser).toBe("hyatt");
    expect(hotels(plain)).toEqual(hotels(o));
    expect(plain.payload.bookings[0].key).toBe("hotel:58392017");
  });

  test("IHG: the brand and the hotel's name on two lines, dates under a Dates heading", async () => {
    const o = await parse("ihg-booking.eml");
    expect(hotels(o)).toEqual([
      "Holiday Inn Express & Suites Boston Garden | 280 Friend Street, Boston, MA 02114 | 2027-03-22 > 2027-03-24",
    ]);
    expect(o.payload.bookings[0].key).toBe("hotel:47291834");
  });
});

describe("messages", () => {
  test("a raw email keeps its Message-ID, sender, subject and sending time", async () => {
    const m = await load("united-booking.eml");
    expect(m).toMatchObject({
      messageId: "<20270104151244.N7QX2B.booking@united.com>",
      from: "United Airlines <unitedairlines@united.com>",
      subject: "eTicket Itinerary and Receipt for Confirmation N7QX2B",
      sentAt: "2027-01-04T15:12:44.000Z",
      collector: "upload",
    });
    // Quoted-printable decoded: the soft line break inside "receipt" is gone.
    expect(m.html).toContain("this email receipt");
  });

  test("pasted text, forwarded by hand: the brand comes from the forwarded header, the same paste is one message", async () => {
    const text = [
      "---------- Forwarded message ---------",
      "From: Delta Air Lines <DeltaAirLines@t.delta.com>",
      "Date: Fri, Jan 8, 2027 at 11:03 AM",
      "Subject: Your Flight Receipt",
      "",
      "Confirmation Number",
      "GH7K2P",
      "Wed, 10 Mar 2027",
      "DELTA 1123",
      "Atlanta 09:20AM",
      "Boston 11:58AM",
      "ATL-BOS",
    ].join("\n");
    const m = await fromPastedText(text);
    expect(m.messageId).toMatch(/^paste:[0-9a-f]{64}$/);
    expect((await fromPastedText(text)).messageId).toBe(m.messageId);
    const o = parseMessage({ ...m, from: undefined });
    expect(o.parser).toBe("delta");
    expect(flights(o)).toEqual(["DL1123 ATL-BOS 2027-03-10T09:20 > 2027-03-10T11:58"]);
  });

  test("something that looks like a booking but can't be read is kept for review", () => {
    const o = parseMessage({
      messageId: "<x@example.test>",
      collector: "paste",
      subject: "Your reservation confirmation",
      text: "Thanks for your reservation. Confirmation code to follow.",
    });
    expect(o.status).toBe("needs_review");
  });
});

describe("reading helpers", () => {
  test("dates in the ways emails print them", () => {
    const text = "Tue, Sep 03, 2024 · 5 Mar 2027 · Mar-05-2027 · 03/12/2027 · 2027-03-05 · Wednesday, March 3, 2027";
    expect(findDates(text).map((d) => d.value)).toEqual([
      "2024-09-03",
      "2027-03-05",
      "2027-03-05",
      "2027-03-12",
      "2027-03-05",
      "2027-03-03",
    ]);
    expect(findDates("Feb 30, 2027")).toEqual([]);
  });

  test("times, 12 and 24 hour", () => {
    expect(findTimes("08:05 AM, 12:30 pm, 12:10 a.m., 18:45, 3 pm, noon 2027").map((t) => t.value)).toEqual([
      "08:05",
      "12:30",
      "00:10",
      "18:45",
      "15:00",
    ]);
  });

  test("schema.org times become local wall-clock times", () => {
    expect(wallClock("2027-03-20T08:30:00-04:00")).toBe("2027-03-20T08:30");
    expect(wallClock("2027-03-23T22:05:00Z", "America/New_York")).toBe("2027-03-23T18:05");
    expect(wallClock("2027-03-10")).toBe("2027-03-10T00:00");
  });

  test("HTML to lines: cells and blocks on their own lines, entities decoded, source line breaks are spaces", () => {
    expect(
      htmlToLines("<table><tr><td>Holiday&nbsp;Inn\n Express</td><td>A &amp; B</td></tr></table><p>x<br>y</p>"),
    ).toEqual(["Holiday Inn Express", "A & B", "x", "y"]);
  });

  test("microdata nests items and reads content, datetime and href", () => {
    const items = extractMicrodata(
      '<div itemscope itemtype="http://schema.org/LodgingReservation"><meta itemprop="reservationNumber" content="1">' +
        '<div itemprop="reservationFor" itemscope itemtype="http://schema.org/Hotel"><span itemprop="name">The <b>Inn</b></span></div>' +
        '<time itemprop="checkinDate" datetime="2027-01-01">Jan 1</time></div>',
    );
    expect(items).toEqual([
      {
        "@type": "LodgingReservation",
        reservationNumber: "1",
        reservationFor: { "@type": "Hotel", name: "The Inn" },
        checkinDate: "2027-01-01",
      },
    ]);
  });

  test("cancellation wording only counts in the subject or headline, never in fine print", () => {
    expect(isCancellation("Reservation Cancellation #1", [])).toBe(true);
    expect(isCancellation("Free cancellation on your stay", [])).toBe(false);
    expect(isCancellation(undefined, ["Your reservation has been cancelled."])).toBe(true);
    expect(isCancellation(undefined, ["If your flight has been cancelled, we will rebook you."])).toBe(false);
    expect(isCancellation(undefined, ["Cancellation policy: free until 6 PM"])).toBe(false);
  });
});
