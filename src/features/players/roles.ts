/**
 * Each player's role: the part they play in their team's offense and defense, labeled by hand in
 * `data/player-roles.json` (ESPN player id to role). Players not in the file have no role shown.
 */
import { z } from "zod";
import rolesData from "../../../data/player-roles.json";

/** The roles, from the ball handlers out to the bigs. */
export const ROLES = [
  "creator",
  "scorer",
  "shootingStar",
  "comboGuard",
  "shooter",
  "twoWayWing",
  "stretchForward",
  "glue",
  "hub",
  "interiorBig",
  "stretchBig",
  "rimRunner",
] as const;
export type Role = (typeof ROLES)[number];

const schema = z.object({
  players: z.record(z.string().regex(/^\d+$/), z.object({ name: z.string().min(1), role: z.enum(ROLES) })),
});
const roles = schema.parse(rolesData).players;

/** A player's role, by ESPN id, when one is labeled. */
export const playerRole = (id: string): Role | undefined => roles[id]?.role;

/** Every labeled player, by ESPN id. */
export const labeledRoles = (): Readonly<Record<string, { name: string; role: Role }>> => roles;
