/** Shared by the Playwright config and the sign-in setup. */
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

// Next.js reads .env.local for the app; read it here too so the tests see the same Supabase project.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export const E2E_EMAIL = "e2e@example.test";
export const STORAGE_STATE = "playwright/.auth/user.json";
/** Signed-in tests run only when a Supabase project (local in CI, or your own) and its secret key are set. */
export const canSignIn = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);

/** Supabase's admin API, for preparing test accounts. Only the tests use the secret key; the app never does. */
export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Signed-in tests need NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY");
  return createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** True for the throwaway Supabase that CI starts, where sign-ups don't need to confirm by email. */
export const isLocalSupabase = /\/\/(localhost|127\.0\.0\.1)[:/]/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
