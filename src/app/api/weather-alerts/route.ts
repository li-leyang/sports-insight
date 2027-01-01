import { getCalendar } from "@/features/calendar/api";
import { dayIn } from "@/features/calendar/model";
import { addDays } from "@/features/calendar/stays";
import { ALERT_DAYS, getWeatherAlerts } from "@/features/calendar/weather-alerts";
import { getProfile } from "@/features/profile/api";
import { getTrips } from "@/features/trips/api";
import { getAllowedUser } from "@/lib/auth";
import { getTimeZone } from "@/lib/time-zone";

/**
 * Weather alerts for her plans in the days ahead, for the notifications bell. A GET route rather than a server
 * action: server actions run one at a time, and this read (her games, trips and their weather) shouldn't hold
 * up a save she makes meanwhile. Signed-in readers only; the proxy skips API routes, so the check is here.
 */
export async function GET() {
  const user = await getAllowedUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  const [profile, trips, tz] = await Promise.all([getProfile(user.id), getTrips(), getTimeZone()]);
  const today = dayIn(new Date().toISOString(), tz);
  const { stays, stops } = await getCalendar(today, addDays(today, ALERT_DAYS - 1), { home: profile.home, trips });
  const alerts = await getWeatherAlerts({ stays, stops, trips, today });
  return Response.json({ alerts }, { headers: { "cache-control": "private, no-store" } });
}
