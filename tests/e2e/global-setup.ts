import { canSignIn } from "./auth";
import { assertLocalSupabase } from "./local-only";

/**
 * Runs once before any test, server or project: with a secret key the tests make accounts, allowlist emails and
 * set passwords, so the run stops here unless that Supabase is local (local-only.ts). `adminClient` checks again.
 */
export default function globalSetup() {
  if (canSignIn) assertLocalSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL);
}
