import { expect, test } from "@playwright/test";

const signInConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);

test.describe("signed out", () => {
  test("every page leads to the summary and sign-in page", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/en\/login$/);
    await expect(page.getByRole("heading", { level: 1, name: "NBA Journalist Insight" })).toBeVisible();
    await expect(page.getByText("Game prep", { exact: true })).toBeVisible();
    await expect(page.getByText("Calendar and trips", { exact: true })).toBeVisible();
    // No navigation or data before signing in.
    await expect(page.getByRole("link", { name: "Calendar" })).toHaveCount(0);

    await page.goto("/en/players/1966?tab=stats");
    await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fplayers%2F1966%3Ftab%3Dstats$/);
    await page.goto("/zh/teams/9");
    await expect(page).toHaveURL(/\/zh\/login\?next=%2Fzh%2Fteams%2F9$/);
    await expect(page.getByText("赛前功课", { exact: true })).toBeVisible();
  });

  test("switches the sign-in page to 中文", async ({ page }) => {
    await page.goto("/en/login");
    await page.getByRole("radio", { name: "中文" }).click();
    await expect(page).toHaveURL(/\/zh\/login$/);
    await expect(page.getByText("日程与行程", { exact: true })).toBeVisible();
  });

  test("a bad or used sign-in link explains what happened", async ({ page }) => {
    test.skip(!signInConfigured, "needs a Supabase project");
    await page.goto("/en/auth/callback?token_hash=not-a-real-token&type=email");
    await expect(page).toHaveURL(/\/en\/login\?error=link$/);
    await expect(page.getByRole("main").getByRole("alert")).toContainText("expired or was already used");
  });

  test("emails that aren't on the list are refused", async ({ page }) => {
    test.skip(!signInConfigured, "needs a Supabase project");
    await page.goto("/en/login");
    await page.getByRole("button", { name: "Email me a sign-in link" }).click();
    await expect(page.getByRole("heading", { name: "Sign in with an email link" })).toBeVisible();
    await page.getByLabel("Email").filter({ visible: true }).fill("Someone.Else@Example.test");
    await page.getByRole("button", { name: "Send sign-in link" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(
      "someone.else@example.test isn't on the list. Ask the site owner to add it.",
    );
  });
});

test("/api/version reports the build and is never cached", async ({ request }) => {
  const res = await request.get("/api/version");
  expect(res.headers()["cache-control"]).toContain("no-store");
  expect(((await res.json()) as { version: string }).version).toMatch(/^\d+\.\d+\.(\d+|x)(-dev)?$/);
});
