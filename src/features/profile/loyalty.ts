/**
 * Loyalty programs on the profile. Neither program has a public API for linking accounts, so we keep the
 * member number and status, and show them on matching flights and hotels with a link to the account.
 */
import type { MarriottStatus, UnitedStatus } from "@/lib/supabase/database.types";

export const UNITED_STATUSES = [
  "member",
  "silver",
  "gold",
  "platinum",
  "1k",
] as const satisfies readonly UnitedStatus[];
export const MARRIOTT_STATUSES = [
  "member",
  "silver",
  "gold",
  "platinum",
  "titanium",
  "ambassador",
] as const satisfies readonly MarriottStatus[];

export const UNITED_ACCOUNT_URL = "https://www.united.com/en/us/myunited";
export const MARRIOTT_ACCOUNT_URL = "https://www.marriott.com/loyalty/myAccount/default.mi";

/** A flight on United (or United Express), by airline name or "UA" flight number. */
export function isUnitedFlight(flight: { airline?: string; flightNumber?: string }): boolean {
  return /\bunited\b/i.test(flight.airline ?? "") || /^\s*UA\s?\d/i.test(flight.flightNumber ?? "");
}

/** Marriott Bonvoy brands, matched against the hotel name. */
const MARRIOTT_BRANDS =
  /marriott|sheraton|westin|ritz[- ]carlton|st\.? regis|\bw hotel|\bw [a-z]+$|jw |courtyard|residence inn|renaissance|le m[eé]ridien|\bac hotel|aloft|moxy|fairfield|springhill|four points|autograph collection|tribute portfolio|gaylord|delta hotels|element |edition|luxury collection|design hotels|protea|city express|towneplace/i;

export function isMarriottHotel(hotel: { name: string }): boolean {
  return MARRIOTT_BRANDS.test(hotel.name);
}
