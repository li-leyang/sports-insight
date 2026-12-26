import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { Database } from "./database.types";
import { getSupabaseEnv } from "./env";

/**
 * Supabase client bound to the signed-in user's cookies.
 * Reads cookies, so call it only at request time (inside <Suspense>), never inside `use cache`.
 */
export async function createClient() {
  const env = getSupabaseEnv();
  if (!env) return undefined;
  // Cookies alone still allow Next's runtime prerender, where the clock can't be read; the client
  // checks session expiry with Date.now(), so mark everything that touches Supabase as request-only.
  await connection();
  const store = await cookies();
  return createServerClient<Database>(env.url, env.key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server Components can't set cookies; the proxy refreshes the session instead.
        }
      },
    },
  });
}
