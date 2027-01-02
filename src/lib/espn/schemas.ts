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

const rawTeamBase = z.object({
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
  }),
});

const rawSeasonSalary = z.object({
  salary: z.number(),
  season: z.object({ year: z.number() }),
});

const rawRosterAthlete = z.object({
  id: z.string(),
  firstName: z.string().default(""),
  lastName: z.string().default(""),
  fullName: z.string(),
  jersey: z.string().optional(),
  age: z.number().optional(),
  /** ISO, e.g. "2004-11-21T08:00Z": midnight Pacific, so the first ten characters are the date. */
  dateOfBirth: z.string().optional(),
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
  /** The head coach only; ESPN doesn't list assistants. `experience` is completed seasons as an NBA head coach. */
  coach: z
    .array(z.object({ id: z.string(), firstName: z.string(), lastName: z.string(), experience: z.number().optional() }))
    .default([]),
});

/** A coach's ESPN profile, read for the photo. */
export const rawCoachProfile = z.object({ headshot: z.object({ href: z.url() }).optional() });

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
    citizenship: z.string().optional(),
    displayHeight: z.string().optional(),
    displayWeight: z.string().optional(),
    displayDOB: z.string().optional(),
    displayDOD: z.string().optional(),
    age: z.number().optional(),
    displayExperience: z.string().optional(),
    displayDraft: z.string().optional(),
    debutYear: z.number().optional(),
    active: z.boolean().optional(),
  }),
});

export const rawAthleteOverview = z.object({
  statistics: z
    .object({
      // Empty ({}) for players from before ESPN's stats begin, like Larry Bird.
      names: z.array(z.string()).default([]),
      splits: z.array(z.object({ displayName: z.string(), stats: z.array(z.string()) })).default([]),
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
  rotowire: z.object({ headline: z.string().optional(), story: z.string().optional() }).optional(),
  awards: z
    .array(
      z.object({
        name: z.string(),
        displayCount: z.string().optional(),
        /** Season end years, newest first, e.g. "2013" for 2012-13. */
        seasons: z.array(z.string()).default([]),
      }),
    )
    .default([]),
});
export type RawAthleteOverview = z.infer<typeof rawAthleteOverview>;

const rawGameLogEvent = z.object({
  id: z.string(),
  atVs: z.string(),
  gameDate: z.string(),
  score: z.string().optional(),
  gameResult: z.string().optional(),
  /** ESPN's note on special games: "NBA Cup Championship", "NBA All-Star - Semifinals ...", "Rescheduled from Jan 11". */
  eventNote: z.string().optional().catch(undefined),
  opponent: z.object({
    id: z.string(),
    /** Missing for a preseason opponent from outside the league (Melbourne United in October 2025). */
    abbreviation: z.string().optional(),
    displayName: z.string(),
    logo: z.string().optional(),
  }),
});

/**
 * `athletes/{id}/gamelog` (`?season=<end year>` for an earlier one): a season's games with full box score lines, grouped
 * by season type and month.
 */
export const rawAthleteGameLog = z.object({
  names: z.array(z.string()).default([]),
  events: z.record(z.string(), rawGameLogEvent).default({}),
  seasonTypes: z
    .array(
      z.object({
        displayName: z.string(),
        categories: z
          .array(
            z.object({ events: z.array(z.object({ eventId: z.string(), stats: z.array(z.string()) })).default([]) }),
          )
          .default([]),
      }),
    )
    .default([]),
});
export type RawAthleteGameLog = z.infer<typeof rawAthleteGameLog>;

/** `athletes/{id}/stats`: one row per season (and per team when traded), in categories. */
export const rawAthleteStats = z.object({
  categories: z
    .array(
      z.object({
        name: z.string(),
        /** "Regular Season Averages", "Postseason Totals". */
        displayName: z.string().optional(),
        names: z.array(z.string()),
        statistics: z
          .array(
            z.object({
              teamId: z.string().optional(),
              teamSlug: z.string().optional(),
              season: z.object({ year: z.number(), displayName: z.string() }),
              stats: z.array(z.string()),
            }),
          )
          .default([]),
        /** Career totals or averages, in `names` order. */
        totals: z.array(z.string()).default([]),
      }),
    )
    .default([]),
  teams: z
    .record(z.string(), z.object({ id: z.string(), abbreviation: z.string(), displayName: z.string().optional() }))
    .default({}),
});
export type RawAthleteStats = z.infer<typeof rawAthleteStats>;

/** `athletes/{id}/splits`: this season's averages split by venue, result, month, opponent and more. */
export const rawAthleteSplits = z.object({
  names: z.array(z.string()).default([]),
  splitCategories: z
    .array(
      z.object({
        name: z.string(),
        splits: z.array(z.object({ displayName: z.string(), stats: z.array(z.string()) })).default([]),
      }),
    )
    .default([]),
});
export type RawAthleteSplits = z.infer<typeof rawAthleteSplits>;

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
        neutralSite: z.boolean().default(false),
        notes: z.array(z.object({ headline: z.string().optional() })).default([]),
        competitors: z.array(rawCompetitor),
        broadcasts: z.array(rawBroadcast).default([]),
        status: z.object({
          type: z.object({
            state: z.enum(["pre", "in", "post"]),
            shortDetail: z.string().optional(),
            detail: z.string().optional(),
          }),
          /** Quarter, 5 and up for overtimes; 0 before tip-off. */
          period: z.number().optional(),
          /** Game clock in the period, e.g. "5:21" or "0.0". */
          displayClock: z.string().optional(),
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

const rawStandingEntries = z.object({
  entries: z.array(z.object({ team: rawTeamBase, stats: z.array(rawStandingStat) })),
});

export const rawStandingsResponse = z.object({
  children: z.array(
    z.object({
      name: z.string(),
      standings: rawStandingEntries,
    }),
  ),
});

/** Standings with `level=3`: conferences, each with its three divisions. */
export const rawDivisionStandingsResponse = z.object({
  children: z.array(
    z.object({
      abbreviation: z.string(),
      children: z.array(z.object({ name: z.string(), standings: rawStandingEntries })),
    }),
  ),
});

export const rawSeasonResponse = z.object({
  year: z.number(),
  types: z.object({
    items: z.array(z.object({ slug: z.string(), startDate: z.string(), endDate: z.string() })),
  }),
});

/** `summary?event={id}`: one game's header and box score (teams' totals and every player's line). */
/** One play of a game's play-by-play. */
export const rawPlay = z.object({
  type: z.object({ text: z.string().default("") }).default({ text: "" }),
  text: z.string().default(""),
  awayScore: z.number().default(0),
  homeScore: z.number().default(0),
  period: z.object({ number: z.number() }),
  /** Time left in the period: "11:43", or "45.2" in the last minute. */
  clock: z.object({ displayValue: z.string() }),
  scoringPlay: z.boolean().default(false),
  scoreValue: z.number().default(0),
  shootingPlay: z.boolean().default(false),
  pointsAttempted: z.number().default(0),
  team: z.object({ id: z.string() }).optional(),
  /** The players in it, the one who made the play first (the shooter, then an assister or a blocker). */
  participants: z.array(z.object({ athlete: z.object({ id: z.string() }) })).default([]),
  /** When it happened, in real time (ISO): the "End Game" play's is when the game ended. */
  wallclock: z.string().optional().catch(undefined),
});
export type RawPlay = z.infer<typeof rawPlay>;

export const rawGameSummary = z.object({
  header: z.object({
    season: z.object({ year: z.number(), type: z.number() }),
    competitions: z
      .array(
        z.object({
          date: z.string(),
          status: z.object({ type: z.object({ completed: z.boolean() }) }),
          competitors: z.array(z.object({ id: z.string(), homeAway: z.string(), score: z.string().optional() })),
        }),
      )
      .min(1),
  }),
  boxscore: z
    .object({
      teams: z
        .array(
          z.object({
            team: z.object({ id: z.string(), abbreviation: z.string() }),
            statistics: z.array(z.object({ name: z.string(), displayValue: z.string() })).default([]),
          }),
        )
        .default([]),
      players: z
        .array(
          z.object({
            team: z.object({ id: z.string() }),
            statistics: z
              .array(
                z.object({
                  keys: z.array(z.string()).default([]),
                  athletes: z
                    .array(
                      z.object({
                        athlete: z.object({ id: z.string(), displayName: z.string() }),
                        starter: z.boolean().default(false),
                        didNotPlay: z.boolean().default(false),
                        stats: z.array(z.string()).default([]),
                      }),
                    )
                    .default([]),
                }),
              )
              .default([]),
          }),
        )
        .default([]),
    })
    .optional(),
  /** Every play, in order: what the play-by-play reading in src/lib/espn/plays.ts works from. */
  plays: z.array(rawPlay).default([]),
});
export type RawGameSummary = z.infer<typeof rawGameSummary>;

/**
 * The same `/summary` read while a game is on, for the post-game interview tools: the status with period and
 * clock, each side's score by period, every player's line so far (with headshots) and the play-by-play. Read
 * leniently: a field ESPN leaves out mid-game loses only that detail.
 */
export const rawLiveSummary = z.object({
  header: z.object({
    competitions: z
      .array(
        z.object({
          status: z.object({
            displayClock: z.string().optional().catch(undefined),
            period: z.number().optional().catch(undefined),
            type: z.object({
              name: z.string().default(""),
              state: z.enum(["pre", "in", "post"]),
              completed: z.boolean().default(false),
              detail: z.string().default(""),
            }),
          }),
          competitors: z
            .array(
              z.object({
                id: z.string(),
                homeAway: z.enum(["home", "away"]),
                score: z.string().optional().catch(undefined),
                winner: z.boolean().optional().catch(undefined),
                linescores: z
                  .array(z.object({ displayValue: z.string().optional().catch(undefined) }).loose())
                  .default([])
                  .catch([]),
                team: z
                  .object({
                    abbreviation: z.string().optional().catch(undefined),
                    displayName: z.string().optional().catch(undefined),
                  })
                  .loose()
                  .default({}),
              }),
            )
            .length(2),
        }),
      )
      .min(1),
  }),
  boxscore: z
    .object({
      players: z
        .array(
          z.object({
            team: z.object({ id: z.string() }),
            statistics: z
              .array(
                z.object({
                  keys: z.array(z.string()).default([]),
                  athletes: z
                    .array(
                      z.object({
                        athlete: z.object({
                          id: z.string(),
                          displayName: z.string(),
                          jersey: z.string().optional().catch(undefined),
                          headshot: z.object({ href: z.string() }).optional().catch(undefined),
                          position: z.object({ abbreviation: z.string() }).optional().catch(undefined),
                        }),
                        starter: z.boolean().default(false),
                        didNotPlay: z.boolean().default(false),
                        stats: z.array(z.string()).default([]),
                      }),
                    )
                    .default([]),
                }),
              )
              .default([]),
          }),
        )
        .default([]),
    })
    .optional()
    .catch(undefined),
  plays: z.array(rawPlay).default([]).catch([]),
});
export type RawLiveSummary = z.infer<typeof rawLiveSummary>;

/**
 * The same `/summary`, only for when a game starts and ends (the live windows): its time and status, and each
 * play's wall clock time, the last of which is the final buzzer.
 */
export const rawGameClock = z.object({
  header: z.object({
    competitions: z
      .array(
        z.object({
          date: z.string(),
          status: z.object({
            period: z.number().optional().catch(undefined),
            type: z.object({
              name: z.string().default(""),
              state: z.enum(["pre", "in", "post"]),
              completed: z.boolean().default(false),
              detail: z.string().default(""),
            }),
          }),
        }),
      )
      .min(1),
  }),
  plays: z
    .array(z.object({ wallclock: z.string().optional().catch(undefined) }))
    .default([])
    .catch([]),
});

/**
 * Who plays in a game, from the same `/summary`: enough to find the game in a team's schedule. The rest of the
 * header (time, status, teams and score) is read leniently, for games no current schedule has (an earlier
 * season's): a field ESPN leaves out only loses that fallback, never the game.
 */
export const rawGameTeams = z.object({
  header: z.object({
    competitions: z
      .array(
        z.object({
          competitors: z.array(z.object({ id: z.string(), homeAway: z.string() }).loose()),
          date: z.string().optional().catch(undefined),
          neutralSite: z.boolean().optional().catch(undefined),
          status: z.unknown().optional(),
        }),
      )
      .min(1),
  }),
  gameInfo: z
    .object({ venue: rawVenue.optional().catch(undefined) })
    .optional()
    .catch(undefined),
});

/** `/transactions`: ESPN's one-line notes on signings, waivers and trades. */
export const rawTransactionsResponse = z.object({
  transactions: z
    .array(
      z.object({
        date: z.string(),
        description: z.string(),
        /** Missing when the request already names one team. */
        team: z.object({ id: z.string() }).optional(),
      }),
    )
    .default([]),
});

/** ESPN's ids are numbers in the news JSON and strings elsewhere. */
const anyId = z.union([z.string(), z.number()]).transform(String);

const rawNewsCategory = z
  .object({
    type: z.string().optional(),
    description: z.string().optional(),
    athleteId: anyId.optional(),
    teamId: anyId.optional(),
    eventId: anyId.optional(),
    /** The league a team or athlete category belongs to: 46 is the NBA (ESPN also tags WNBA and college). */
    leagueId: z.number().optional(),
    sportId: z.number().optional(),
  })
  .loose();

const rawNewsLinks = z
  .object({
    web: z.object({ href: z.string().optional() }).loose().optional(),
  })
  .loose();

export const rawNewsResponse = z.object({
  articles: z.array(
    z
      .object({
        id: anyId,
        type: z.string().default("Story"),
        headline: z.string(),
        description: z.string().optional(),
        published: z.string(),
        premium: z.boolean().default(false),
        byline: z.string().nullish(),
        links: rawNewsLinks.optional(),
        categories: z.array(rawNewsCategory).default([]),
      })
      .loose(),
  ),
});

export const rawArticleResponse = z.object({
  headlines: z
    .array(
      z
        .object({
          id: anyId,
          headline: z.string(),
          byline: z.string().nullish(),
          premium: z.boolean().default(false),
          story: z.string().default(""),
        })
        .loose(),
    )
    .min(1),
});

export const rawInjuriesResponse = z.object({
  injuries: z.array(
    z.object({
      id: z.string(),
      injuries: z
        .array(
          z
            .object({
              status: z.string(),
              date: z.string().optional(),
              shortComment: z.string().optional(),
              longComment: z.string().optional(),
              athlete: z
                .object({
                  displayName: z.string(),
                  links: z.array(z.object({ href: z.string(), rel: z.array(z.string()).default([]) })).default([]),
                  team: z.object({ id: z.string() }).optional(),
                })
                .loose(),
              details: z
                .object({
                  type: z.string().optional(),
                  detail: z.string().optional(),
                  side: z.string().optional(),
                  returnDate: z.string().optional(),
                })
                .loose()
                .optional(),
            })
            .loose(),
        )
        .default([]),
    }),
  ),
});
