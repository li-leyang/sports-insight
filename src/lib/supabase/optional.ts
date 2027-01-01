import "server-only";

/**
 * Reads a page can render without.
 *
 * The rule: a read is optional when it only refines a part of a page that is still true without it, and that part
 * can say so. Her changes to the travel days her games call for (`travel_day_moves`, `travel_destinations`) and
 * the clashes she kept (`calendar_conflict_acks`) are optional: without them the calendar shows the travel days
 * her games call for and every clash, with a line saying her changes couldn't be loaded. Her games, events, trips
 * and profile are core: without them a page would look like she has no plans, so their errors surface as the
 * page's error. Writes are never optional: a save that fails says so. The clash checks before a save read her
 * changes optionally too, since they only warn: a save of an event shouldn't fail because a table for travel
 * changes is missing. Today's other Supabase reads follow the same rule on their own: the brief
 * (src/features/brief/api.ts) and the notification controls (src/features/push/api.ts) show empty and log, and the
 * bell's read marks (src/app/api/notification-reads) show items unread.
 *
 * An optional read that fails (a table whose migration hasn't been run yet, PostgREST's PGRST205, or any other
 * error) is logged on the server with what failed, and answers its fallback with `failed: true` for the page to
 * show. Nothing is swallowed silently. See docs/operations.md, Migrations.
 */

/**
 * PostgREST's and Postgres's codes for a table, column or function that isn't there: the database is behind the
 * code (a migration not run yet). PGRST205 table, PGRST204 column, PGRST202 function; 42P01 undefined table,
 * 42703 undefined column, 42883 undefined function.
 */
const MISSING_SCHEMA = new Set(["PGRST205", "PGRST204", "PGRST202", "42P01", "42703", "42883"]);

/** True when `code` says the database doesn't have a table, column or function the code reads. */
export function isMissingSchema(code: string | undefined): boolean {
  return code !== undefined && MISSING_SCHEMA.has(code);
}

/** A Supabase error carried in a thrown Error's `cause`, as the loaders throw them. */
function codeOf(error: unknown): string | undefined {
  const cause = error instanceof Error ? error.cause : undefined;
  return typeof cause === "object" && cause !== null && "code" in cause && typeof cause.code === "string"
    ? cause.code
    : undefined;
}

export interface OptionalResult<T> {
  data: T;
  /** The read failed and `data` is the fallback: the page says this part couldn't be loaded. */
  failed: boolean;
}

/** Runs an optional read (see the rule above): its data, or on any error the fallback, logged and marked failed. */
export async function optionalRead<T>(what: string, read: () => Promise<T>, fallback: T): Promise<OptionalResult<T>> {
  try {
    return { data: await read(), failed: false };
  } catch (error) {
    const reason = isMissingSchema(codeOf(error)) ? ": its table isn't in the database (a migration not run?)" : "";
    console.error(`Optional read of ${what} failed${reason}; showing the page without it`, error);
    return { data: fallback, failed: true };
  }
}
