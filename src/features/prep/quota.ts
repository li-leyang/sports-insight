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
