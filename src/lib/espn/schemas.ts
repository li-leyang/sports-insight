/**
 * Zod schemas for the parts of ESPN's public NBA JSON we rely on.
 * ESPN's API is unofficial, so we validate at the edge and keep every field we
 * do not strictly need optional. Unknown fields are stripped.
 */
import { z } from "zod";

const logo = z.object({
  href: z.string(),
  rel: z.array(z.string()).default([]),
});

export const rawTeamBase = z.object({
  id: z.string(),
  abbreviation: z.string(),
  displayName: z.string(),
  shortDisplayName: z.string().optional(),
  name: z.string().optional(),
  location: z.string().optional(),
  color: z.string().optional(),
  alternateColor: z.string().optional(),
  logos: z.array(logo).optional(),
  /** Scoreboard responses use a single `logo` URL instead of `logos`. */
  logo: z.string().optional(),
});
export type RawTeamBase = z.infer<typeof rawTeamBase>;

export const rawTeamsResponse = z.object({
  sports: z.array(
    z.object({
      leagues: z.array(z.object({ teams: z.array(z.object({ team: rawTeamBase })) })),
    }),
  ),
});

const rawAddress = z.object({ city: z.string().optional(), state: z.string().optional() });
const rawVenue = z.object({ fullName: z.string().optional(), address: rawAddress.optional() });

const rawRecordItem = z.object({
  type: z.string().optional(),
  summary: z.string(),
  stats: z.array(z.object({ name: z.string(), value: z.number() })).default([]),
});

export const rawTeamResponse = z.object({
  team: rawTeamBase.extend({
    franchise: z.object({ venue: rawVenue.optional() }).optional(),
    record: z.object({ items: z.array(rawRecordItem).default([]) }).optional(),
    standingSummary: z.string().optional(),
  }),
});

const rawSeasonSalary = z.object({
  salary: z.number(),
  season: z.object({ year: z.number() }),
});

export const rawRosterAthlete = z.object({
  id: z.string(),
  firstName: z.string().default(""),
  lastName: z.string().default(""),
  fullName: z.string(),
  jersey: z.string().optional(),
  age: z.number().optional(),
  displayHeight: z.string().optional(),
  displayWeight: z.string().optional(),
  birthPlace: z
    .object({ city: z.string().optional(), state: z.string().optional(), country: z.string().optional() })
    .optional(),
  college: z.object({ name: z.string().optional() }).optional(),
  headshot: z.object({ href: z.string() }).optional(),
  position: z.object({ displayName: z.string().optional(), abbreviation: z.string().optional() }).optional(),
  injuries: z.array(z.object({ status: z.string().optional() })).default([]),
  contracts: z.array(rawSeasonSalary).default([]),
  contract: z
    .object({
      salary: z.number(),
      yearsRemaining: z.number(),
      season: z.object({ year: z.number() }),
      active: z.boolean().optional(),
    })
    .optional(),
  experience: z.object({ years: z.number() }).optional(),
});
export type RawRosterAthlete = z.infer<typeof rawRosterAthlete>;

export const rawRosterResponse = z.object({
  athletes: z.array(rawRosterAthlete),
});

const rawStatSummaryItem = z.object({ name: z.string(), displayValue: z.string() });

export const rawAthleteResponse = z.object({
  athlete: z.object({
    id: z.string(),
    firstName: z.string().default(""),
    lastName: z.string().default(""),
    displayName: z.string(),
    jersey: z.string().optional(),
    headshot: z.object({ href: z.string() }).optional(),
    position: z.object({ displayName: z.string().optional(), abbreviation: z.string().optional() }).optional(),
    team: rawTeamBase.optional(),
    statsSummary: z
      .object({ displayName: z.string().optional(), statistics: z.array(rawStatSummaryItem).default([]) })
      .optional(),
    displayBirthPlace: z.string().optional(),
    displayHeight: z.string().optional(),
    displayWeight: z.string().optional(),
    displayDOB: z.string().optional(),
    age: z.number().optional(),
    displayExperience: z.string().optional(),
    displayDraft: z.string().optional(),
    debutYear: z.number().optional(),
  }),
});

const rawGameLogEvent = z.object({
  id: z.string(),
  atVs: z.string(),
  gameDate: z.string(),
  score: z.string().optional(),
  gameResult: z.string().optional(),
  opponent: z.object({
    id: z.string(),
    abbreviation: z.string(),
    displayName: z.string(),
    logo: z.string().optional(),
  }),
});

export const rawAthleteOverview = z.object({
  statistics: z
    .object({
      names: z.array(z.string()),
      splits: z.array(z.object({ displayName: z.string(), stats: z.array(z.string()) })),
    })
    .optional(),
  gameLog: z
    .object({
      statistics: z
        .array(
          z.object({
            names: z.array(z.string()),
            events: z.array(z.object({ eventId: z.string(), stats: z.array(z.string()) })),
          }),
        )
        .default([]),
      events: z.record(z.string(), rawGameLogEvent).default({}),
    })
    .optional(),
  news: z
    .array(
      z.object({
        id: z.union([z.string(), z.number()]).transform(String),
        headline: z.string(),
        description: z.string().optional(),
        published: z.string(),
        links: z.object({ web: z.object({ href: z.string() }).optional() }).optional(),
        images: z.array(z.object({ url: z.string() })).default([]),
      }),
    )
    .default([]),
  rotowire: z.object({ headline: z.string(), story: z.string().optional() }).optional(),
  awards: z.array(z.object({ name: z.string(), displayCount: z.string().optional() })).default([]),
});
export type RawAthleteOverview = z.infer<typeof rawAthleteOverview>;

const rawCompetitor = z.object({
  homeAway: z.enum(["home", "away"]),
  team: rawTeamBase,
  /** Schedule responses use `{ value }`, scoreboard responses use a string. */
  score: z.union([z.string(), z.object({ value: z.number() })]).optional(),
  winner: z.boolean().optional(),
});

const rawBroadcast = z.union([
  z.object({ media: z.object({ shortName: z.string() }) }),
  z.object({ names: z.array(z.string()) }),
]);

export const rawEvent = z.object({
  id: z.string(),
  date: z.string(),
  name: z.string(),
  competitions: z
    .array(
      z.object({
        venue: rawVenue.optional(),
        competitors: z.array(rawCompetitor),
        broadcasts: z.array(rawBroadcast).default([]),
        status: z.object({
          type: z.object({
            state: z.enum(["pre", "in", "post"]),
            shortDetail: z.string().optional(),
            detail: z.string().optional(),
          }),
        }),
      }),
    )
    .min(1),
});
export type RawEvent = z.infer<typeof rawEvent>;

export const rawScheduleResponse = z.object({ events: z.array(rawEvent).default([]) });
export const rawScoreboardResponse = z.object({ events: z.array(rawEvent).default([]) });

const rawStandingStat = z.object({
  name: z.string().optional(),
  type: z.string().optional(),
  displayValue: z.string().optional(),
});

export const rawStandingsResponse = z.object({
  children: z.array(
    z.object({
      name: z.string(),
      standings: z.object({
        entries: z.array(z.object({ team: rawTeamBase, stats: z.array(rawStandingStat) })),
      }),
    }),
  ),
});

export const rawSeasonResponse = z.object({
  year: z.number(),
  types: z.object({
    items: z.array(z.object({ slug: z.string(), startDate: z.string(), endDate: z.string() })),
  }),
});
