/**
 * The end-to-end tests make accounts, allowlist emails and set passwords with Supabase's secret key. They do it
 * only on a throwaway local Supabase (`supabase start`, as CI does), never on a hosted project: the test password
 * is public in this repository, so an allowlisted test account there would be a way in. There is no override.
 */

/** True for a Supabase on this machine: localhost or 127.0.0.1, over http or https, on any port. */
export function isLocalSupabaseUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const { protocol, hostname } = new URL(url);
    return (protocol === "http:" || protocol === "https:") && (hostname === "localhost" || hostname === "127.0.0.1");
  } catch {
    return false;
  }
}

/** Throws, with what to do instead, unless `url` is a local Supabase. */
export function assertLocalSupabase(url: string | undefined): void {
  if (isLocalSupabaseUrl(url)) return;
  throw new Error(
    `Refusing to prepare test accounts on ${where(url)}: ` +
      "the end-to-end tests only run against a local Supabase. Start one with `npx supabase start` and set " +
      "NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY from " +
      "`npx supabase status` (see docs/operations.md, Tests), or let CI run them.",
  );
}

/** The host to name in the error: never the whole address, which could carry a key. */
function where(url: string | undefined): string {
  if (!url) return "an unset NEXT_PUBLIC_SUPABASE_URL";
  try {
    return new URL(url).host;
  } catch {
    return "a NEXT_PUBLIC_SUPABASE_URL that isn't an address";
  }
}
