import { expect, type Page, test } from "@playwright/test";
import { adminClient, isLocalSupabase } from "./auth";

/**
 * Password accounts, signed out at the start of each test. Each device gets its own account, since these
 * tests change its password; the shared signed-in session in the other specs is never touched.
 */
test.describe.configure({ mode: "serial" });

const PASSWORD = "court-side-2026";
const NEW_PASSWORD = "baseline-7-jumper";
let email = "";

test.beforeEach(async ({}, testInfo) => {
  email = `e2e-password-${testInfo.project.name.split(" ")[0]}@example.test`;
});

/** An allowlisted, confirmed account with `PASSWORD`, created or reset for each test. */
async function resetAccount() {
  const admin = adminClient();
  expect((await admin.from("allowed_emails").upsert({ email })).error).toBeNull();
  const created = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (created.error) {
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const user = data.users.find((u) => u.email === email);
    expect(user).toBeTruthy();
    const updated = await admin.auth.admin.updateUserById(user?.id ?? "", { password: PASSWORD });
    expect(updated.error).toBeNull();
  }
}

/**
 * A visible field by label. Clicking a tab before the page has hydrated briefly leaves React's hidden
 * copy of the previous form in the page, so plain label lookups can match twice.
 */
function field(page: Page, label: string | RegExp) {
  return page.getByLabel(label, typeof label === "string" ? { exact: true } : undefined).filter({ visible: true });
}

async function signIn(page: Page, password: string) {
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("signs in with a password and goes where you were headed; a wrong password is refused", async ({ page }) => {
  await resetAccount();
  await page.goto("/en/rankings");
  await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Frankings$/);
  await signIn(page, "not-the-password");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "That email and password don't match. Try again, or reset your password.",
  );
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(field(page, "Password")).toHaveAttribute("type", "text");
  await signIn(page, PASSWORD);
  await expect(page).toHaveURL(/\/en\/rankings$/);
});

test("changes the password on Profile, then signs in with the new one", async ({ page }) => {
  await resetAccount();
  await page.goto("/en/login?next=%2Fen%2Fprofile");
  await signIn(page, PASSWORD);
  await expect(page).toHaveURL(/\/en\/profile$/);

  await field(page, /^New password/).fill(NEW_PASSWORD);
  await field(page, "Confirm password").fill("something-else");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("The two passwords don't match.");
  // Like most sites, password boxes are cleared after an error.
  await field(page, /^New password/).fill(NEW_PASSWORD);
  await field(page, "Confirm password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("status")).toHaveText("Password saved");

  await page.context().clearCookies();
  await page.goto("/en/login");
  await signIn(page, PASSWORD);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("don't match");
  await signIn(page, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/en$/);
});

test("a password reset link opens the new-password page and signs you in", async ({ page }) => {
  await resetAccount();
  const { data, error } = await adminClient().auth.admin.generateLink({ type: "recovery", email });
  expect(error).toBeNull();
  const link = new URLSearchParams({ token_hash: data.properties?.hashed_token ?? "", type: "recovery" });
  await page.goto(`/zh/auth/callback?${link}`);
  await expect(page).toHaveURL(/\/zh\/auth\/reset-password$/);
  await expect(page.getByRole("heading", { level: 1, name: "设置新密码" })).toBeVisible();
  await field(page, /^新密码/).fill(NEW_PASSWORD);
  await field(page, "确认密码").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "保存密码" }).click();
  await expect(page).toHaveURL(/\/zh$/);
});

test("the reset page without a valid link goes back to sign-in", async ({ page }) => {
  await page.goto("/en/auth/reset-password");
  await expect(page).toHaveURL(/\/en\/login\?error=link$/);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("expired or was already used");
});

test("creating an account: only invited emails, and an existing account is pointed to sign-in", async ({ page }) => {
  await resetAccount();
  await page.goto("/en/login");
  await page.getByRole("tab", { name: "Create account" }).click();
  const register = async (address: string, password = PASSWORD, confirm = password) => {
    await field(page, "Email").fill(address);
    await field(page, /^Password/).fill(password);
    await field(page, "Confirm password").fill(confirm);
    await page.getByRole("button", { name: "Create account", exact: true }).click();
  };
  const alert = page.getByRole("main").getByRole("alert");

  await register("Not.Invited@Example.test");
  await expect(alert).toHaveText("not.invited@example.test isn't on the list. Ask the site owner to add it.");
  await register(email, PASSWORD, "a-different-one");
  await expect(alert).toHaveText("The two passwords don't match.");
  await register(email);
  await expect(alert).toHaveText(`${email} already has an account. Sign in, or use Forgot password to set a new one.`);
});

test("a new invited email can create an account and is signed in", async ({ page }, testInfo) => {
  // The hosted project confirms new accounts by email, which a test can't open; CI's local Supabase doesn't.
  test.skip(!isLocalSupabase, "needs sign-ups without email confirmation (CI's local Supabase)");
  const admin = adminClient();
  const fresh = `e2e-new-${testInfo.project.name.split(" ")[0]}-${Date.now()}@example.test`;
  expect((await admin.from("allowed_emails").upsert({ email: fresh })).error).toBeNull();

  await page.goto("/en/login?next=%2Fen%2Ftrips");
  await page.getByRole("tab", { name: "Create account" }).click();
  await field(page, "Email").fill(fresh);
  await field(page, /^Password/).fill(PASSWORD);
  await field(page, "Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/trips$/);
});
