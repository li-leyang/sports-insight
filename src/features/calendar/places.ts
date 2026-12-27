import { gameTimeZone } from "@/features/games/time";
import { teamExtra } from "@/i18n/names";
import type { Game } from "@/lib/nba/types";
import type { GamePlace } from "./stays";

/** Where a game is played: the venue for neutral-site games (Paris, the NBA Cup final), else the home arena. */
export function gamePlace(game: Game): GamePlace | undefined {
  const at = game.venue?.location ?? teamExtra(game.home.team.id);
  const timeZone = gameTimeZone(game);
  if (!at || !timeZone) return undefined;
  const home = game.home.team;
  // "Los Angeles Lakers" minus "Lakers"; ESPN almost always sends the venue city anyway.
  const city = game.venue?.city ?? (home.name.replace(new RegExp(`\\s*${home.shortName}$`), "") || home.name);
  return { city, lat: at.lat, lon: at.lon, timeZone };
}
