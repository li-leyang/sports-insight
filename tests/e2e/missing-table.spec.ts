import { execFileSync } from "node:child_process";
import { expect } from "@playwright/test";
import { assertLocalSupabase } from "./local-only";
import { test } from "./own-account";

/**
 * Today and the calendar with a table for her changes missing, as when code reading 0031's travel_destinations
 * was deployed before the migration was run and both pages failed whole ("Could not find the table ... in the
 * schema cache"). The table is renamed away on the local Supabase, so PostgREST answers PGRST205 for it, and
 * renamed back after. Its own Playwright project, run after every other (playwright.config.ts), so no other test
 * reads the calendar meanwhile. The loaders' rule: src/lib/supabase/optional.ts.
 */

const TABLE = "travel_destinations";
const HIDDEN = "travel_destinations_e2e_hidden";

/**
 * Runs one SQL statement on the local Supabase (`supabase db query` targets the local database unless told
 * otherwise, and takes one statement at a time), then has PostgREST reload its schema.
 */
function sql(statement: string) {
  assertLocalSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const [cli, ...args] = process.env.CI ? ["supabase"] : ["npx", "--yes", "supabase@3.8.0"];
  for (const query of [statement, "notify pgrst, 'reload schema'"]) {
    execFileSync(cli, [...args, "db", "query", query], { stdio: "pipe" });
  }
}

const restore = () => sql(`alter table if exists public.${HIDDEN} rename to ${TABLE}`);

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

test.afterAll(restore);

test("Today and the calendar render without travel_destinations, and say her changes couldn't be loaded", async ({
  page,
  account,
}) => {
  const { admin, id: userId } = account;
  const day = inDays(2);
  const saved = await admin
    .from("events")
    .insert({ user_id: userId, title: "E2E missing table", type: "other", starts_on: day });
  expect(saved.error).toBeNull();

  sql(`alter table if exists public.${TABLE} rename to ${HIDDEN}`);
  try {
    // PostgREST reloads its schema cache a moment after the notify; the app's Supabase must be the one changed.
    await expect
      .poll(async () => (await admin.from(TABLE).select("stay_id").limit(1)).error?.code, { timeout: 20_000 })
      .toBe("PGRST205");

    const notice = "Your travel day changes can't be loaded right now";

    await page.goto("/en");
    const myDay = page.getByRole("region", { name: "My day" });
    await expect(myDay.getByRole("status")).toContainText(notice);
    // The rest of the page is there: the scoreboard and the top stories.
    await expect(page.getByRole("region", { name: "Around the league" })).toBeVisible();
    await expect(page.getByText("Something went wrong")).toHaveCount(0);

    await page.goto(`/en/calendar?month=${day.slice(0, 7)}`);
    await expect(page.getByRole("heading", { name: "Calendar", level: 1 })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: notice })).toBeVisible();
    // Her events, a core read, are still on it.
    await expect(page.locator(`[data-day="${day}"]`)).toContainText("E2E missing table");

    await page.goto("/zh/calendar");
    await expect(page.getByRole("status").filter({ hasText: "暂时无法加载你对出行日的调整" })).toBeVisible();
  } finally {
    restore();
  }
  await expect
    .poll(async () => (await admin.from(TABLE).select("stay_id").limit(1)).error, { timeout: 20_000 })
    .toBeNull();
});
