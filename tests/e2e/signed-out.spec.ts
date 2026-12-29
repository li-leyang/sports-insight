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

test.describe("app version", () => {
  test("the sign-in page shows the deployed version, the same as /api/version, never cached", async ({ page }) => {
    const res = await page.request.get("/api/version");
    expect(res.headers()["cache-control"]).toContain("no-store");
    const server = (await res.json()) as { version: string; commit: string | null };
    expect(server.version).toMatch(/^\d+\.\d+\.(\d+|x)(-dev)?$/);

    for (const locale of ["en", "zh"]) {
      await page.goto(`/${locale}/login`);
      const badge = page.getByTestId("app-version").filter({ visible: true });
      await expect(badge).toHaveText(`v${server.version}`);
      await badge.click();
      const details = page.getByRole("dialog", { name: locale === "en" ? "App version" : "应用版本" });
      await expect(details).toContainText(`v${server.version}`);
      if (server.commit) {
        await expect(details.getByRole("link", { name: server.commit.slice(0, 7) })).toHaveAttribute(
          "href",
          `https://github.com/li-leyang/sports-insight/commit/${server.commit}`,
        );
      }
      await page.keyboard.press("Escape");
      await expect(details).toBeHidden();
    }
  });

  test("an open page notices a new deploy and offers to reload into it", async ({ page }) => {
    const live = (await (await page.request.get("/api/version")).json()) as { version: string };
    await page.route("/api/version", (route) =>
      route.fulfill({ json: { version: "99.0.0", commit: "b".repeat(40), builtAt: new Date().toISOString() } }),
    );
    await page.goto("/en/login");
    const badge = page.getByTestId("app-version").filter({ visible: true });
    await expect(badge).toHaveText("v99.0.0");
    await expect(badge).toHaveAccessibleName("The app was updated to v99.0.0. Reload to use it");

    await page.unroute("/api/version");
    await badge.click();
    await expect(page.getByTestId("app-version").filter({ visible: true })).toHaveText(`v${live.version}`);
  });
});
