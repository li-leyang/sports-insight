import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { adminClient, E2E_EMAIL } from "./auth";
import { CRON_SECRET, GOOGLE_MOCK_URL, TRAVEL_SYNC_TOKEN } from "./google";

/**
 * Booking emails into Trips: linking Gmail (Google faked by tests/e2e/google-mock.mjs), the first sync,
 * a schedule change, a cancellation, a hand edit that imports leave alone, an uploaded .eml, a duplicate,
 * the scheduled sync's guard, and unlinking. Desktop only (playwright.config.ts): one writer for the shared account.
 */
test.describe("travel from email", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!TRAVEL_SYNC_TOKEN, "needs TRAVEL_SYNC_TOKEN for this Supabase project (see tests/e2e/google.ts)");

  const mock = (path: string, body?: unknown) =>
    fetch(`${GOOGLE_MOCK_URL}${path}`, { method: "POST", body: body ? JSON.stringify(body) : undefined }).then((r) =>
      r.json(),
    );

  /** This account's imported trips, emails and Gmail link, gone; manual trips stay. */
  async function clear() {
    const admin = adminClient();
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const user = data.users.find((u) => u.email === E2E_EMAIL)!;
    const [flights, hotels] = await Promise.all([
      admin.from("flights").select("trip_id").eq("user_id", user.id).eq("source", "email"),
      admin.from("hotels").select("trip_id").eq("user_id", user.id).eq("source", "email"),
    ]);
    const trips = [...new Set([...(flights.data ?? []), ...(hotels.data ?? [])].map((r) => r.trip_id))];
    if (trips.length) await admin.from("trips").delete().in("id", trips);
    await admin.from("travel_imports").delete().eq("user_id", user.id);
    const anon = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: { persistSession: false },
      },
    );
    await anon.rpc("travel_sync_delete_gmail", { p_token: TRAVEL_SYNC_TOKEN, p_user: user.id });
    await mock("/_test/reset");
  }

  test.beforeAll(clear);
  test.afterAll(clear);

  const flight = (page: Page, number: string) => page.locator(`[data-flight="${number}"]`);
  const hotel = (page: Page, name: string) => page.locator(`[data-hotel="${name}"]`);
  const imports = (page: Page) => page.getByRole("region", { name: "From your email" });

  /** Reloads Trips until the background sync has written what's expected. */
  async function reloadUntil(page: Page, check: () => Promise<boolean>) {
    await expect
      .poll(
        async () => {
          await page.reload();
          return check();
        },
        { timeout: 30_000, intervals: [500, 1000, 2000] },
      )
      .toBe(true);
  }

  test("connecting Gmail adds the last year's bookings, each to its own trip, and skips newsletters", async ({
    page,
  }) => {
    await mock("/_test/mail", { files: ["united-booking.eml", "marriott-booking.eml", "united-newsletter.eml"] });
    await page.goto("/en/trips");
    await imports(page).getByRole("link", { name: "Connect Gmail" }).click();
    await expect(page).toHaveURL(/\/en\/trips$/);
    await expect(imports(page).getByRole("status")).toContainText("Gmail is connected");
    await expect(imports(page)).toContainText("Connected to e2e.traveler@gmail.test");

    // The first sync reads the three emails one by one: wait for the last, not just the first booking.
    await reloadUntil(page, async () =>
      ((await imports(page).textContent()) ?? "").includes("Emails that weren't bookings: 1"),
    );
    await expect(flight(page, "UA1757")).toContainText("SFO");
    await expect(flight(page, "UA1757")).toContainText("EWR");
    await expect(flight(page, "UA1757")).toContainText("From email");
    await expect(flight(page, "UA1757")).toContainText("N7QX2B");
    await expect(hotel(page, "Boston Marriott Copley Place")).toContainText("83920174");
    // A trip per destination, named after its city.
    await expect(page.getByRole("heading", { name: "New York", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Boston", exact: true })).toBeVisible();
    // The newsletter is logged but folded away.
    await expect(imports(page)).toContainText("Emails that weren't bookings: 1");
    await expect(imports(page).locator('[data-import-status="imported"]')).toHaveCount(2);

    // On the calendar, the flight out is a travel day to New York.
    await page.goto("/en/calendar?month=2027-03");
    const day = page.locator('[data-day="2027-03-05"]');
    await expect(day.locator('[data-tile="travel"] [data-destination]')).toHaveText("New York");
  });

  test("a hand edit wins; a change replaces the return flight; a cancellation crosses out the hotel", async ({
    page,
  }) => {
    // Move the outbound flight by hand: later emails leave it alone.
    await page.goto("/en/trips");
    await flight(page, "UA1757").getByRole("button", { name: "Edit" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Departs").fill("2027-03-05T09:05");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();

    // Gmail's history also lists a draft it has since replaced: reading it is a 404, which must not stop the sync.
    await mock("/_test/gone", {});
    await mock("/_test/mail", { files: ["united-change.eml", "marriott-cancel.eml"] });
    await imports(page).getByRole("button", { name: "Check now" }).click();
    await expect(flight(page, "UA1144")).toBeVisible();
    await expect(flight(page, "UA2280")).toHaveAttribute("data-cancelled", "true");
    await expect(flight(page, "UA2280")).toContainText("Cancelled");
    await expect(flight(page, "UA1757")).toContainText("9:05");
    await expect(flight(page, "UA1757")).not.toHaveAttribute("data-cancelled");
    await expect(hotel(page, "Boston Marriott Copley Place")).toHaveAttribute("data-cancelled", "true");
    await expect(imports(page)).toContainText("Kept your edits: UA1757 SFO-EWR");

    // Cancelled flights aren't travel days on the calendar; the new one is.
    await page.goto("/en/calendar?month=2027-03");
    await expect(page.locator('[data-day="2027-03-08"] [data-tile="travel"]')).toHaveCount(0);
    await expect(page.locator('[data-day="2027-03-09"] [data-tile="travel"]')).toHaveCount(1);
  });

  test("missing a trip? an uploaded email joins the trip it falls in; the same email twice is one", async ({
    page,
  }) => {
    await page.goto("/en/trips");
    const add = async (file: string) => {
      await imports(page).getByRole("button", { name: "Add from an email" }).click();
      const dialog = page.getByRole("dialog", { name: "Add a trip from an email" });
      await dialog.getByLabel("Email file (.eml)").setInputFiles(`tests/fixtures/travel-emails/${file}`);
      await dialog.getByRole("button", { name: "Add", exact: true }).click();
      return dialog;
    };
    let dialog = await add("delta-booking.eml");
    await expect(dialog.getByRole("status")).toHaveText("Added to Trips.");
    await dialog.getByRole("button", { name: "Close" }).click();
    // Delta to Boston on the Marriott stay's dates: the same trip.
    await expect(page.locator('[data-trip="Boston"] [data-flight="DL1123"]')).toBeVisible();
    await expect(page.locator('[data-trip="Boston"] [data-hotel="Boston Marriott Copley Place"]')).toBeVisible();

    dialog = await add("united-booking.eml");
    await expect(dialog.getByRole("status")).toHaveText("This email was already added.");
  });

  test("the scheduled sync needs Vercel's secret; unlinking revokes the grant at Google", async ({ page, request }) => {
    expect((await request.post("/api/travel/gmail/sync")).status()).toBe(401);
    // The booking is cancelled; the scheduled run must bring that in. The shared Supabase project may hold other
    // linked accounts (sealed with another site's key, so they fail here): only this account's outcome counts.
    // (A cancellation, not a new booking: a new city would make the page look up its weather.)
    await mock("/_test/mail", { files: ["united-cancel.eml"] });
    const run = await request.post("/api/travel/gmail/sync", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
    expect(run.status()).toBe(200);
    expect((await run.json()).accounts).toBeGreaterThanOrEqual(1);
    await page.goto("/en/trips");
    await expect(flight(page, "UA1144")).toContainText("Cancelled");

    page.once("dialog", (d) => d.accept());
    await imports(page).getByRole("button", { name: "Disconnect" }).click();
    // Unlinking re-renders all of Trips (with each trip's weather), which can take a few seconds on CI.
    await expect(imports(page).getByRole("link", { name: "Connect Gmail" })).toBeVisible({ timeout: 15_000 });
    const state = await fetch(`${GOOGLE_MOCK_URL}/_test/state`).then((r) => r.json());
    expect(state.revoked).toEqual(["mock-refresh-token"]);
    // Imported trips stay.
    await expect(flight(page, "UA1144")).toBeVisible();
  });

  test("在中文界面也一样", async ({ page }) => {
    await page.goto("/zh/trips");
    const card = page.getByRole("region", { name: "来自邮件" });
    await expect(card.getByRole("link", { name: "连接 Gmail" })).toBeVisible();
    await expect(card).toContainText("最近的邮件");
    await expect(flight(page, "UA2280")).toContainText("已取消");
    await expect(flight(page, "UA1144")).toContainText("来自邮件");
  });
});
