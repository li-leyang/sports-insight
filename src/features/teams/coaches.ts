/**
 * A team's coaching staff: ESPN's head coach (live) and the assistants from `data/team-coaches.json`
 * (Wikipedia's roster templates, via `npm run sync:coaches`), with Chinese names.
 */
import "server-only";

import { z } from "zod";
import { type Dataset, dataset, withSchema } from "@/lib/datasets";
import coachData from "../../../data/team-coaches.json";
import type { Locale } from "@/i18n/config";
import { normalizeName } from "@/i18n/names";
import type { HeadCoach } from "@/lib/nba/types";

const person = z.object({ name: z.string(), zh: z.string().optional() });
export const coachFile = z.object({
  teams: z.record(
    z.string(),
    z.object({
      headCoach: person.extend({ interim: z.boolean().optional() }),
      assistants: z.array(person.extend({ role: z.enum(["associate", "lead"]).optional() })),
    }),
  ),
});
type Staffs = z.infer<typeof coachFile>["teams"];
const bundled: Staffs = coachFile.parse(coachData).teams;

/** Every team's staff from Wikipedia, the freshest copy (src/lib/datasets.ts), with when it was read. */
export async function coachingStaffs(): Promise<Dataset<Staffs>> {
  return dataset("team-coaches", coachData, (file) => withSchema(coachFile)(file)?.teams);
}

export type AssistantRole = "associate" | "lead";

export interface Coach {
  name: string;
  /** Simplified Chinese name, when known. */
  zh?: string;
}

export interface CoachingStaff {
  head?: Coach & Pick<HeadCoach, "experience" | "headshot"> & { interim: boolean };
  assistants: (Coach & { role?: AssistantRole })[];
}

/** "J.B. Bickerstaff" and "J. B. Bickerstaff", or "Jordi Fernandez" and "Jordi Fernández", are the same. */
const sameName = (a: string, b: string) =>
  normalizeName(a).replaceAll(" ", "") === normalizeName(b).replaceAll(" ", "");

/**
 * ESPN's head coach wins, since it updates as soon as a coach is hired or fired; the synced file adds the
 * Chinese name and interim flag when it lists the same person.
 */
export function coachingStaff(
  teamId: string,
  espnHead: HeadCoach | undefined,
  staffs: Staffs = bundled,
): CoachingStaff {
  const synced = staffs[teamId];
  const listed = synced?.headCoach;
  const head = espnHead
    ? {
        name: espnHead.name,
        experience: espnHead.experience,
        headshot: espnHead.headshot,
        ...(listed && sameName(listed.name, espnHead.name)
          ? { zh: listed.zh, interim: listed.interim ?? false }
          : { interim: false }),
      }
    : listed && { name: listed.name, zh: listed.zh, interim: listed.interim ?? false };
  return { head, assistants: synced?.assistants ?? [] };
}

/** The coach's name in the reader's language. */
export function coachName(coach: Coach, locale: Locale): string {
  return locale === "zh" ? (coach.zh ?? coach.name) : coach.name;
}
