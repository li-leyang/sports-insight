/** Shared by the Playwright config and the sign-in setup. */
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

// Next.js reads .env.local for the app; read it here too so the tests see the same Supabase project.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export const E2E_EMAIL = "e2e@example.test";
export const STORAGE_STATE = "playwright/.auth/user.json";
/** The stand-in for the model APIs the app talks to in the tests (tests/e2e/mock-ai.mjs). */
// Next to the Google mock (tests/e2e/google.ts), which takes the app's port + 99.
export const mockAiPort = Number(process.env.MOCK_AI_PORT ?? 3298);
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

/**
 * Allowlists and creates an account (confirmed) if needed, and returns its id. Each device gets its own in
 * the tests that change account data, so tests running side by side never share one.
 */
export async function ensureAccount(email: string): Promise<string> {
  const admin = adminClient();
  const allow = await admin.from("allowed_emails").upsert({ email });
  if (allow.error) throw new Error(allow.error.message);
  const created = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (created.data.user) return created.data.user.id;
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const user = data.users.find((u) => u.email === email);
  if (!user) throw new Error(`No account for ${email}`);
  return user.id;
}

/** The one-time sign-in link the email contains, as a path on the site (Supabase's admin API mints it). */
export async function signInPath(email: string, next: string): Promise<string> {
  const { data, error } = await adminClient().auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties?.hashed_token) throw new Error(`No sign-in link for ${email}: ${error?.message}`);
  const link = new URLSearchParams({ token_hash: data.properties.hashed_token, type: "email", next });
  return `/en/auth/callback?${link}`;
}
