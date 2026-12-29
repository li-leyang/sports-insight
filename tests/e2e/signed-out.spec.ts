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

test.describe("privacy policy and terms", () => {
  const limitedUse =
    "The app's use and transfer of information received from Google APIs to any other app will adhere to the " +
    "Google API Services User Data Policy, including the Limited Use requirements.";

  test("open signed out in English, from the bare addresses too", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page).toHaveURL(/\/en\/privacy$/);
    await expect(page.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeVisible();
    await expect(page.getByText(limitedUse)).toBeVisible();
    await expect(page.getByRole("link", { name: "Google API Services User Data Policy" })).toHaveAttribute(
      "href",
      "https://developers.google.com/terms/api-services-user-data-policy",
    );
    await expect(page.getByText(/read-only access \(the gmail\.readonly scope\)/)).toBeVisible();
    await expect(page.getByText(/The HTML and text are kept for 90 days/)).toBeVisible();
    await expect(page.getByText(/contact the person who invited you/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Google's terms for the free tier" })).toHaveAttribute(
      "href",
      "https://aistudio.google.com/docs/terms#data-use-unpaid",
    );
    await expect(page.getByText(/never sells it, never uses it for advertising/)).toBeVisible();

    await page.goto("/terms");
    await expect(page).toHaveURL(/\/en\/terms$/);
    await expect(page.getByRole("heading", { level: 1, name: "Terms of Use" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Provided as is" })).toBeVisible();
    await expect(page.getByText(/Check every fact before you use it on air or in print/)).toBeVisible();
  });

  test("open signed out in Chinese, and the bare addresses follow the saved language", async ({ page, context }) => {
    await page.goto("/zh/privacy");
    await expect(page.getByRole("heading", { level: 1, name: "隐私政策" })).toBeVisible();
    await expect(page.getByText(limitedUse)).toBeVisible();
    await expect(page.getByText(/包括其中的“有限使用”（Limited Use）要求/)).toBeVisible();
    await expect(page.getByText(/HTML 和文本保留 90 天/)).toBeVisible();

    await page.goto("/zh/terms");
    await expect(page.getByRole("heading", { level: 1, name: "使用条款" })).toBeVisible();
    await expect(page.getByText(/在播出或刊发前，请核实每一个事实/)).toBeVisible();

    await context.addCookies([{ name: "si-locale", value: "zh", url: new URL(page.url()).origin }]);
    await page.goto("/privacy");
    await expect(page).toHaveURL(/\/zh\/privacy$/);
    await page.goto("/terms");
    await expect(page).toHaveURL(/\/zh\/terms$/);
  });

  test("the sign-in page links to both", async ({ page }) => {
    await page.goto("/en/login");
    const links = page.getByRole("navigation", { name: "Privacy and terms" });
    await expect(links.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/en/privacy");
    await expect(links.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/en/terms");
    await links.getByRole("link", { name: "Privacy" }).click();
    await expect(page).toHaveURL(/\/en\/privacy$/);
    await page.getByRole("navigation", { name: "Privacy and terms" }).getByRole("link", { name: "Terms" }).click();
    await expect(page).toHaveURL(/\/en\/terms$/);

    await page.goto("/zh/login");
    await expect(
      page.getByRole("navigation", { name: "隐私与条款" }).getByRole("link", { name: "隐私" }),
    ).toHaveAttribute("href", "/zh/privacy");
  });
});

test("/api/version reports the build and is never cached", async ({ request }) => {
  const res = await request.get("/api/version");
  expect(res.headers()["cache-control"]).toContain("no-store");
  expect(((await res.json()) as { version: string }).version).toMatch(/^\d+\.\d+\.(\d+|x)(-dev)?$/);
});
