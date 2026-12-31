import { test as setup } from "@playwright/test";
import { E2E_EMAIL, ensureAccount, signIn, STORAGE_STATE } from "./auth";

/**
 * Signs the test user in once and saves the session for the signed-in tests: the account is allowlisted and
 * given the test password through Supabase's admin API, then signs in on the sign-in page like a person does.
 */
setup("sign in", async ({ page }) => {
  await ensureAccount(E2E_EMAIL);
  await signIn(page, E2E_EMAIL);
  await page.context().storageState({ path: STORAGE_STATE });
});
