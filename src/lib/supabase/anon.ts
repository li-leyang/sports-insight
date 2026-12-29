import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { getSupabaseEnv } from "./env";

/**
 * Supabase client with no signed-in user, for server work that isn't a person's request (scheduled syncs).
 * It reaches only what the publishable key may: public data and functions that check their own token.
 */
export function createAnonClient() {
  const env = getSupabaseEnv();
  return env
    ? createClient<Database>(env.url, env.key, { auth: { persistSession: false, autoRefreshToken: false } })
    : undefined;
}
