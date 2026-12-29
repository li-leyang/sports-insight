/**
 * A team's owners from `data/team-owners.json` (the infobox of each team's English Wikipedia article,
 * via `npm run sync:owners`), with Chinese names.
 */
import "server-only";

import { z } from "zod";
import { type Dataset, dataset, withSchema } from "@/lib/datasets";
import ownerData from "../../../data/team-owners.json";
import type { Locale } from "@/i18n/config";

export const OWNER_NOTES = [
  "majority",
  "minority",
  "coOwner",
  "governor",
  "suspended",
  "chairman",
  "executiveChairman",
  "chairmanCeo",
] as const;
export type OwnerNote = (typeof OWNER_NOTES)[number];

const named = z.object({ name: z.string(), zh: z.string().optional() });
const owner = named.extend({
  kind: z.enum(["person", "org"]),
  /** A role or stake, or an ownership percentage like "69%". */
  note: z.union([z.enum(OWNER_NOTES), z.string().regex(/^\d+(?:\.\d+)?%$/)]).optional(),
  /** The holding company the person owns the team through. */
  via: named.optional(),
});
export const ownerFile = z.object({
  teams: z.record(z.string(), z.object({ pendingSale: z.boolean().optional(), owners: z.array(owner).min(1) })),
});

export type Owner = z.infer<typeof owner>;
export interface TeamOwnership {
  owners: Owner[];
  /** Wikipedia notes that the team is being sold. */
  pendingSale: boolean;
}

type Owners = z.infer<typeof ownerFile>["teams"];
const bundled: Owners = ownerFile.parse(ownerData).teams;

/** Every team's owners from Wikipedia, the freshest copy (src/lib/datasets.ts), with when it was read. */
export async function teamOwners(): Promise<Dataset<Owners>> {
  return dataset("team-owners", ownerData, (file) => withSchema(ownerFile)(file)?.teams);
}

export function teamOwnership(teamId: string, owners: Owners = bundled): TeamOwnership | undefined {
  const entry = owners[teamId];
  return entry && { owners: entry.owners, pendingSale: entry.pendingSale ?? false };
}

/** The name in the reader's language. */
export function ownerName(who: { name: string; zh?: string }, locale: Locale): string {
  return locale === "zh" ? (who.zh ?? who.name) : who.name;
}

/** Whether a note is a percentage stake rather than a named role. */
export function isPercent(note: string): boolean {
  return note.endsWith("%");
}
