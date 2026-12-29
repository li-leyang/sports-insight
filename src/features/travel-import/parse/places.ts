/**
 * Airports and airlines the parsers need to know: each airport's city (to name a new trip and for its
 * weather) and time zone (to turn a UTC time into the local time the trips table keeps).
 * Covers every NBA market and the main US and Canadian airports; unknown codes still import, as codes.
 */

const AIRPORTS: Record<string, [city: string, timeZone: string]> = {
  ATL: ["Atlanta", "America/New_York"],
  AUS: ["Austin", "America/Chicago"],
  BDL: ["Hartford", "America/New_York"],
  BNA: ["Nashville", "America/Chicago"],
  BOS: ["Boston", "America/New_York"],
  BUF: ["Buffalo", "America/New_York"],
  BUR: ["Los Angeles", "America/Los_Angeles"],
  BWI: ["Baltimore", "America/New_York"],
  CHS: ["Charleston", "America/New_York"],
  CLE: ["Cleveland", "America/New_York"],
  CLT: ["Charlotte", "America/New_York"],
  CMH: ["Columbus", "America/New_York"],
  CVG: ["Cincinnati", "America/New_York"],
  DAL: ["Dallas", "America/Chicago"],
  DCA: ["Washington", "America/New_York"],
  DEN: ["Denver", "America/Denver"],
  DFW: ["Dallas", "America/Chicago"],
  DTW: ["Detroit", "America/Detroit"],
  EWR: ["New York", "America/New_York"],
  FLL: ["Fort Lauderdale", "America/New_York"],
  HNL: ["Honolulu", "Pacific/Honolulu"],
  HOU: ["Houston", "America/Chicago"],
  IAD: ["Washington", "America/New_York"],
  IAH: ["Houston", "America/Chicago"],
  IND: ["Indianapolis", "America/Indiana/Indianapolis"],
  JAX: ["Jacksonville", "America/New_York"],
  JFK: ["New York", "America/New_York"],
  LAS: ["Las Vegas", "America/Los_Angeles"],
  LAX: ["Los Angeles", "America/Los_Angeles"],
  LGA: ["New York", "America/New_York"],
  LGB: ["Long Beach", "America/Los_Angeles"],
  MCI: ["Kansas City", "America/Chicago"],
  MCO: ["Orlando", "America/New_York"],
  MDW: ["Chicago", "America/Chicago"],
  MEM: ["Memphis", "America/Chicago"],
  MIA: ["Miami", "America/New_York"],
  MKE: ["Milwaukee", "America/Chicago"],
  MSP: ["Minneapolis", "America/Chicago"],
  MSY: ["New Orleans", "America/Chicago"],
  OAK: ["Oakland", "America/Los_Angeles"],
  OGG: ["Maui", "Pacific/Honolulu"],
  OKC: ["Oklahoma City", "America/Chicago"],
  OMA: ["Omaha", "America/Chicago"],
  ONT: ["Ontario", "America/Los_Angeles"],
  ORD: ["Chicago", "America/Chicago"],
  ORF: ["Norfolk", "America/New_York"],
  PBI: ["West Palm Beach", "America/New_York"],
  PDX: ["Portland", "America/Los_Angeles"],
  PHL: ["Philadelphia", "America/New_York"],
  PHX: ["Phoenix", "America/Phoenix"],
  PIT: ["Pittsburgh", "America/New_York"],
  PVD: ["Providence", "America/New_York"],
  RDU: ["Raleigh", "America/New_York"],
  RIC: ["Richmond", "America/New_York"],
  RNO: ["Reno", "America/Los_Angeles"],
  RSW: ["Fort Myers", "America/New_York"],
  SAN: ["San Diego", "America/Los_Angeles"],
  SAT: ["San Antonio", "America/Chicago"],
  SAV: ["Savannah", "America/New_York"],
  SEA: ["Seattle", "America/Los_Angeles"],
  SFO: ["San Francisco", "America/Los_Angeles"],
  SJC: ["San Jose", "America/Los_Angeles"],
  SJU: ["San Juan", "America/Puerto_Rico"],
  SLC: ["Salt Lake City", "America/Denver"],
  SMF: ["Sacramento", "America/Los_Angeles"],
  SNA: ["Orange County", "America/Los_Angeles"],
  STL: ["St. Louis", "America/Chicago"],
  TPA: ["Tampa", "America/New_York"],
  TUL: ["Tulsa", "America/Chicago"],
  TUS: ["Tucson", "America/Phoenix"],
  ABQ: ["Albuquerque", "America/Denver"],
  ANC: ["Anchorage", "America/Anchorage"],
  BOI: ["Boise", "America/Boise"],
  ELP: ["El Paso", "America/Denver"],
  GEG: ["Spokane", "America/Los_Angeles"],
  // Canada (Toronto's team) and the NBA's games abroad.
  YYZ: ["Toronto", "America/Toronto"],
  YTZ: ["Toronto", "America/Toronto"],
  YVR: ["Vancouver", "America/Vancouver"],
  YUL: ["Montreal", "America/Toronto"],
  YYC: ["Calgary", "America/Edmonton"],
  MEX: ["Mexico City", "America/Mexico_City"],
  CUN: ["Cancun", "America/Cancun"],
  LHR: ["London", "Europe/London"],
  LGW: ["London", "Europe/London"],
  CDG: ["Paris", "Europe/Paris"],
  ORY: ["Paris", "Europe/Paris"],
  FRA: ["Frankfurt", "Europe/Berlin"],
  BER: ["Berlin", "Europe/Berlin"],
  AMS: ["Amsterdam", "Europe/Amsterdam"],
  MAD: ["Madrid", "Europe/Madrid"],
  FCO: ["Rome", "Europe/Rome"],
  MAN: ["Manchester", "Europe/London"],
  DXB: ["Dubai", "Asia/Dubai"],
  AUH: ["Abu Dhabi", "Asia/Dubai"],
  NRT: ["Tokyo", "Asia/Tokyo"],
  HND: ["Tokyo", "Asia/Tokyo"],
  ICN: ["Seoul", "Asia/Seoul"],
  PEK: ["Beijing", "Asia/Shanghai"],
  PKX: ["Beijing", "Asia/Shanghai"],
  PVG: ["Shanghai", "Asia/Shanghai"],
  SHA: ["Shanghai", "Asia/Shanghai"],
  CAN: ["Guangzhou", "Asia/Shanghai"],
  SZX: ["Shenzhen", "Asia/Shanghai"],
  HKG: ["Hong Kong", "Asia/Hong_Kong"],
  MFM: ["Macau", "Asia/Macau"],
  TPE: ["Taipei", "Asia/Taipei"],
  SIN: ["Singapore", "Asia/Singapore"],
  MNL: ["Manila", "Asia/Manila"],
  SYD: ["Sydney", "Australia/Sydney"],
  MEL: ["Melbourne", "Australia/Melbourne"],
};

export const airportCity = (code?: string) => (code ? AIRPORTS[code.toUpperCase()]?.[0] : undefined);
export const airportTimeZone = (code?: string) => (code ? AIRPORTS[code.toUpperCase()]?.[1] : undefined);
export const isKnownAirport = (code: string) => code.toUpperCase() in AIRPORTS;

/** Airline names by IATA code, as the Trips page shows them. */
const AIRLINES: Record<string, string> = {
  AA: "American",
  DL: "Delta",
  UA: "United",
  WN: "Southwest",
  AS: "Alaska",
  B6: "JetBlue",
  HA: "Hawaiian",
  F9: "Frontier",
  NK: "Spirit",
  G4: "Allegiant",
  SY: "Sun Country",
  AC: "Air Canada",
  WS: "WestJet",
  AM: "Aeroméxico",
  BA: "British Airways",
  AF: "Air France",
  KL: "KLM",
  LH: "Lufthansa",
  IB: "Iberia",
  EK: "Emirates",
  QR: "Qatar Airways",
  NH: "ANA",
  JL: "Japan Airlines",
  CX: "Cathay Pacific",
  CA: "Air China",
  MU: "China Eastern",
  CZ: "China Southern",
  KE: "Korean Air",
  OZ: "Asiana",
  SQ: "Singapore Airlines",
  QF: "Qantas",
  OO: "SkyWest",
  YX: "Republic",
  MQ: "Envoy",
  OH: "PSA",
  "9E": "Endeavor",
  QX: "Horizon",
};

export const airlineName = (code?: string) => (code ? AIRLINES[code.toUpperCase()] : undefined);

/** IATA code of an airline written by name ("United Airlines", "DELTA"), if it's one we know. */
export function airlineCode(name?: string): string | undefined {
  if (!name) return undefined;
  const n = name
    .toLowerCase()
    .replace(/\b(air ?lines?|airways|inc\.?|corp\.?)\b/g, "")
    .trim();
  for (const [code, known] of Object.entries(AIRLINES)) {
    const k = known
      .toLowerCase()
      .replace(/\b(air ?lines?|airways)\b/g, "")
      .trim();
    if (k && n === k) return code;
  }
  return undefined;
}
