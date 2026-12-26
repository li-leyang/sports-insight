import { test as setup, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { E2E_EMAIL, STORAGE_STATE } from "./auth";

/**
 * Signs the test user in once and saves the session for the signed-in tests.
 * Uses Supabase's admin API to mint the same one-time link the sign-in email contains,
 * then opens it like a user tapping the link.
 */
setup("sign in", async ({ page }) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Signed-in tests need NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY");
  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

  const allow = await admin.from("allowed_emails").upsert({ email: E2E_EMAIL });
  expect(allow.error).toBeNull();
  // Create the account up front (confirmed); an "already exists" error on reruns is fine.
  await admin.auth.admin.createUser({ email: E2E_EMAIL, email_confirm: true });
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: E2E_EMAIL });
  expect(error).toBeNull();

  const tokenHash = data.properties?.hashed_token;
  expect(tokenHash).toBeTruthy();
  const link = new URLSearchParams({ token_hash: tokenHash ?? "", type: "email", next: "/en" });
  await page.goto(`/en/auth/callback?${link}`);
  await expect(page).toHaveURL(/\/en$/);
  await page.context().storageState({ path: STORAGE_STATE });
});
