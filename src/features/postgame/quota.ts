/**
 * How many post-game runs each person may start, by kind. The database enforces these
 * (public.postgame_limits in supabase/migrations/0019_postgame_interviews.sql); the numbers here are only for
 * showing them, and a unit test keeps the two equal.
 *
 * A game takes about 7 question runs (end of the third; one or two at 5 and 3 minutes left, two when it is close;
 * the final; PR's confirmed player), and each overtime about 4 more.
 */
export const POSTGAME_LIMITS = {
  questions: { perHour: 30, perDay: 80 },
  transcribe: { perHour: 20, perDay: 60 },
  translate: { perHour: 20, perDay: 60 },
} as const;

export type RunKind = keyof typeof POSTGAME_LIMITS;

export interface PostgameQuota {
  hourLeft: number;
  dayLeft: number;
  /** When the next run frees up, if none are left (ISO). */
  retryAt?: string;
}
