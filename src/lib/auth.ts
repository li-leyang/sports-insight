import "server-only";

import { createClient } from "@/lib/supabase/server";

export interface CurrentUser {
  id: string;
  email?: string;
}

/**
 * The signed-in user, or null. Reads cookies, so call it inside <Suspense> and never in `use cache`.
 * Returns undefined when Supabase isn't configured (personal features are then hidden).
 */
export async function getCurrentUser(): Promise<CurrentUser | null | undefined> {
  const supabase = await createClient();
  if (!supabase) return undefined;
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  return claims?.sub ? { id: claims.sub, email: typeof claims.email === "string" ? claims.email : undefined } : null;
}

/** Signed-in user plus a Supabase client for mutations. Throws when signed out. */
export async function requireUserClient() {
  const [user, supabase] = await Promise.all([getCurrentUser(), createClient()]);
  if (!user || !supabase) throw new Error("Not signed in");
  return { user, supabase };
}
