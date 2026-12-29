/**
 * Official Instagram accounts of teams and players, from `data/instagram.json`
 * (Wikidata's "Instagram username", via `npm run sync:instagram`). Not every player has one on Wikidata.
 */
import "server-only";

import { z } from "zod";
import instagramData from "../../data/instagram.json";

const file = z.object({
  accounts: z.object({ teams: z.record(z.string(), z.string()), players: z.record(z.string(), z.string()) }),
});
const { teams, players } = file.parse(instagramData).accounts;

/** The team's Instagram username by ESPN team id, or undefined. */
export const teamInstagram = (teamId: string): string | undefined => teams[teamId];

/** The player's Instagram username by ESPN player id, or undefined. */
export const playerInstagram = (playerId: string): string | undefined => players[playerId];
