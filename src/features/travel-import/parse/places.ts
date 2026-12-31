/**
 * Airlines the parsers need to know, by IATA code. Airports are in src/lib/airports.ts.
 */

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
