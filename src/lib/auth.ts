import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export interface CurrentUser {
  id: string;
  email?: string;
}

/**
 * The signed-in user, or null. Cached per request. Reads cookies, so call it inside <Suspense> and never in `use cache`.
 * Returns undefined when Supabase isn't configured (personal features are then hidden).
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null | undefined> => {
  const supabase = await createClient();
  if (!supabase) return undefined;
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  return claims?.sub ? { id: claims.sub, email: typeof claims.email === "string" ? claims.email : undefined } : null;
});

/** Whether an email is on the allowlist (`public.allowed_emails`). False when Supabase isn't configured. */
export async function isEmailAllowed(email: string): Promise<boolean> {
  const supabase = await createClient();
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("is_email_allowed", { candidate: email });
  if (error) throw new Error(`Allowlist check failed: ${error.message}`);
  return data === true;
}

/**
 * The signed-in user if their email is still on the allowlist, else null (undefined when Supabase isn't
 * configured). Cached per request, so the shell and pages share one check.
 */
export const getAllowedUser = cache(async (): Promise<CurrentUser | null | undefined> => {
  const user = await getCurrentUser();
  if (!user) return user;
  return user.email && (await isEmailAllowed(user.email)) ? user : null;
});

/** Signed-in user plus a Supabase client for mutations. Throws when signed out. */
export async function requireUserClient() {
  const [user, supabase] = await Promise.all([getAllowedUser(), createClient()]);
  if (!user || !supabase) throw new Error("Not signed in");
  return { user, supabase };
}
