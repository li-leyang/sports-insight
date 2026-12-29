/**
 * Official Instagram, X (Twitter) and Weibo accounts of teams and players, from `data/social-accounts.json`
 * (Wikidata's username properties, via `npm run sync:social`). Not every player has one on Wikidata.
 */
import "server-only";

import { z } from "zod";
import accountData from "../../data/social-accounts.json";

const network = z.object({ teams: z.record(z.string(), z.string()), players: z.record(z.string(), z.string()) });
export const accountFile = z.object({ accounts: z.object({ instagram: network, x: network, weibo: network }) });
const accounts = accountFile.parse(accountData).accounts;

export interface SocialAccounts {
  /** Usernames without the "@". */
  instagram?: string;
  x?: string;
  /** A numeric Weibo user ID, or a custom name. */
  weibo?: string;
}

/** The team's accounts by ESPN team id. */
export const teamAccounts = (teamId: string): SocialAccounts => ({
  instagram: accounts.instagram.teams[teamId],
  x: accounts.x.teams[teamId],
  weibo: accounts.weibo.teams[teamId],
});

/** The player's accounts by ESPN player id. */
export const playerAccounts = (playerId: string): SocialAccounts => ({
  instagram: accounts.instagram.players[playerId],
  x: accounts.x.players[playerId],
  weibo: accounts.weibo.players[playerId],
});
