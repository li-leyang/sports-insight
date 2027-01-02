/**
 * The site's Chinese names for AI-written Chinese text (zh-names.ts), from the repo's data files: the index is
 * built once, on first use. Server only: the player files are far too big for the browser.
 */
import "server-only";

import allTimeData from "../../data/players-all-time.json";
import historicalTeamsData from "../../data/historical-teams-zh.json";
import nicknamesData from "../../data/nicknames.json";
import namesData from "../../data/players-zh.json";
import coachData from "../../data/team-coaches.json";
import teamsData from "../../data/teams.json";
import { buildZhNames, type NameContext, withZhNames, type ZhNames, zhNameData } from "./zh-names";

let index: ZhNames | undefined;

/** The index of every name the site has in Chinese. */
function zhNameIndex(): ZhNames {
  index ??= buildZhNames(
    zhNameData({
      rostered: namesData.players,
      allTime: allTimeData.players,
      teams: teamsData,
      coaches: coachData.teams,
      nicknames: nicknamesData.teams,
      formerTeams: historicalTeamsData.teams,
    }),
  );
  return index;
}

/** `text` with the site's Chinese names for any English ones left in it; `context` is what the item is about. */
export function siteZhNames(text: string, context?: NameContext): string {
  return withZhNames(text, zhNameIndex(), context);
}
