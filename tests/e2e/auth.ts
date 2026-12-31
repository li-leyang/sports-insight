/** Shared by the Playwright config and the sign-in setup. */
import { existsSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { assertLocalSupabase, isLocalSupabaseUrl } from "./local-only";

// Next.js reads .env.local for the app; read it here too so the tests see the same Supabase project.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export const E2E_EMAIL = "e2e@example.test";
/**
 * The password every test account signs in with, from `E2E_PASSWORD` (the password tests derive theirs from
 * it). The default is public in this repository, which is fine only because the accounts exist on a local
 * Supabase alone (local-only.ts). The site signs in with email and password only, so the tests do it the same
 * way. Never logged.
 */
export const E2E_PASSWORD = process.env.E2E_PASSWORD || "local-only-e2e-password";
export const STORAGE_STATE = "playwright/.auth/user.json";
/** The stand-in for the model APIs the app talks to in the tests (tests/e2e/mock-ai.mjs). */
// Next to the Google mock (tests/e2e/google.ts), which takes the app's port + 99.
export const mockAiPort = Number(process.env.MOCK_AI_PORT ?? 3298);
/**
 * Signed-in tests run when a Supabase and its secret key are set. That Supabase must be local (`supabase start`,
 * as in CI): the Playwright config and `adminClient` refuse any other (local-only.ts).
 */
export const canSignIn = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);

/** Supabase's admin API, for preparing test accounts. Only the tests use the secret key; the app never does. */
export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Signed-in tests need NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY");
  // Before anything is made: no test account, allowlisted email or password ever lands on a hosted project.
  assertLocalSupabase(url);
  return createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** True for a throwaway local Supabase, like CI's, where sign-ups don't need to confirm by email. */
export const isLocalSupabase = isLocalSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);

/**
 * Allowlists and creates an account (confirmed) with `password` if needed, or gives an account made before
 * the password again, and returns its id. Each device gets its own in the tests that change account data, so
 * tests running side by side never share one.
 */
export async function ensureAccount(email: string, password = E2E_PASSWORD): Promise<string> {
  const admin = adminClient();
  const allow = await admin.from("allowed_emails").upsert({ email });
  if (allow.error) throw new Error(allow.error.message);
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.data.user) return created.data.user.id;
  const id = await accountId(email);
  const updated = await admin.auth.admin.updateUserById(id, { password, email_confirm: true });
  if (updated.error) throw new Error(`Can't set the password for ${email}: ${updated.error.message}`);
  return id;
}

/** The id of the account with this email. */
async function accountId(email: string): Promise<string> {
  const { data, error } = await adminClient().auth.admin.listUsers({ perPage: 1000 });
  const user = data?.users.find((u) => u.email === email);
  if (!user) throw new Error(`No account for ${email}: ${error?.message ?? "not found"}`);
  return user.id;
}

/**
 * A visible field by label. Clicking a tab before the page has hydrated briefly leaves React's hidden copy of
 * the previous form in the page, so plain label lookups can match twice.
 */
export function field(page: Page, label: string | RegExp) {
  return page.getByLabel(label, typeof label === "string" ? { exact: true } : undefined).filter({ visible: true });
}

/** Signs in on the sign-in page with email and password, like a person, and waits to land on `next`. */
export async function signIn(page: Page, email: string, next = "/en", password = E2E_PASSWORD) {
  await page.goto(`/en/login?${new URLSearchParams({ next })}`);
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === next);
}
