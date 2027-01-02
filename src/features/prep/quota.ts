/**
 * How many generations each person may start. The database enforces these
 * (supabase/migrations/0013_pregame_preps.sql); the numbers here are only for showing them, and a unit test
 * keeps the two equal.
 */
export const PREPS_PER_HOUR = 5;
export const PREPS_PER_DAY = 20;

export interface Quota {
  hourLeft: number;
  dayLeft: number;
  /** When the next run frees up, if none are left (ISO). */
  retryAt?: string;
}

/**
 * Google Search calls the prep's web check may make in a day, for the whole site: the free tier counts grounded
 * requests per Google Cloud project (20 a day for Gemini Live 1). The database enforces it
 * (supabase/migrations/0035_prep_web_check.sql); a unit test keeps the two equal.
 */
export const WEB_CHECKS_PER_DAY = 20;

export interface WebCheckQuota {
  dayLeft: number;
  /** When a check can run again, if none can now (ISO). */
  retryAt?: string;
}
