import { expect, type Page, test } from "@playwright/test";
import { adminClient, ensureAccount, signInPath } from "./auth";

/**
 * Notifications, with the browser's push service stood in for (no real push service is reached): turning them on
 * saves this device's subscription for her, the settings save what to push and when, and turning them off forgets
 * the device. What a push shows and where its tap goes are unit tested (tests/unit/service-worker.test.ts). Each
 * device has its own account; the tests in this file run in order.
 */
test.describe.configure({ mode: "serial" });

let userId = "";
let endpoint = "";
let email = "";
let phone = false;

/**
 * PushManager and the permission prompt, faked: subscribing hands back a made-up https subscription. On the phone
 * (an iPhone) the page also runs as the installed app, the only place iOS takes web notifications.
 */
async function fakePush(page: Page, address: string, installed: boolean) {
  await page.addInitScript(
    ({ address, installed }) => {
      if (installed) {
        const matchMedia = window.matchMedia.bind(window);
        window.matchMedia = (query: string) =>
          query === "(display-mode: standalone)"
            ? ({ ...matchMedia(query), matches: true } as MediaQueryList)
            : matchMedia(query);
      }
      let permission: NotificationPermission = "default";
      let subscription: PushSubscription | null = null;
      Object.defineProperty(Notification, "permission", { get: () => permission });
      Notification.requestPermission = async () => (permission = "granted");
      const make = () =>
        ({
          endpoint: address,
          toJSON: () => ({ endpoint: address, keys: { p256dh: "B".repeat(87), auth: "A".repeat(22) } }),
          unsubscribe: async () => ((subscription = null), true),
        }) as unknown as PushSubscription;
      PushManager.prototype.getSubscription = async () => subscription;
      PushManager.prototype.subscribe = async () => (subscription = make());
    },
    { address, installed },
  );
}

test.beforeEach(async ({ page }, testInfo) => {
  const device = testInfo.project.name.split(" ")[0];
  phone = device === "phone";
  email = `e2e-push-${device}@example.test`;
  userId = await ensureAccount(email);
  endpoint = `https://push.example.test/e2e/${device}`;
  const admin = adminClient();
  expect((await admin.from("push_subscriptions").delete().eq("user_id", userId)).error).toBeNull();
  expect((await admin.from("push_settings").delete().eq("user_id", userId)).error).toBeNull();
  await fakePush(page, endpoint, phone && !testInfo.title.startsWith("in Safari"));
  await page.goto(await signInPath(email, "/en"));
  await expect(page).toHaveURL(/\/en$/);
});

test("in Safari on iPhone it explains how to install the app first", async ({ page }) => {
  test.skip(!phone, "iPhone only");
  const card = page.getByRole("region", { name: "Notifications" });
  await expect(card.getByText(/tap Share, then Add to Home Screen/)).toBeVisible();
  await expect(card.getByRole("button", { name: "Turn on" })).toHaveCount(0);
});

test("turning notifications on from Today saves this device, and off forgets it", async ({ page }) => {
  const card = page.getByRole("region", { name: "Notifications" });
  await expect(card.getByText(/Your morning brief at 08:00/)).toBeVisible();
  await card.getByRole("button", { name: "Turn on" }).click();
  await expect(card.getByText("On for this device")).toBeVisible();
  const admin = adminClient();
  const saved = await admin.from("push_subscriptions").select("endpoint, locale, device").eq("user_id", userId);
  expect(saved.data).toEqual([{ endpoint, locale: "en", device: expect.any(String) }]);

  await card.getByRole("button", { name: "Turn off" }).click();
  await expect(card.getByRole("button", { name: "Turn on" })).toBeVisible();
  await expect
    .poll(async () => (await admin.from("push_subscriptions").select("endpoint").eq("user_id", userId)).data)
    .toEqual([]);
});

test("the settings save what to push, the morning time and quiet hours", async ({ page }) => {
  await page.getByRole("region", { name: "Notifications" }).getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/en\/profile#notifications$/);
  const settings = page.getByRole("region", { name: "Notification settings" });
  await settings.getByRole("button", { name: "Turn on" }).click();
  await expect(settings.getByText("On for this device")).toBeVisible();
  await expect(settings.getByText(/Devices: .+ \(this device\)/)).toBeVisible();

  await settings.getByRole("switch", { name: "Insider scoops" }).click();
  await expect(settings.getByRole("switch", { name: "Insider scoops" })).toHaveAttribute("aria-checked", "false");
  await expect(settings.getByText("Saved")).toBeVisible();
  await settings.getByLabel("Morning brief at").fill("07:30");
  await expect(settings.getByText("Saved")).toBeVisible();

  const admin = adminClient();
  await expect
    .poll(
      async () =>
        (await admin.from("push_settings").select("scoops, morning_at, quiet_start").eq("user_id", userId)).data,
    )
    .toEqual([{ scoops: false, morning_at: "07:30:00", quiet_start: "00:00:00" }]);

  // Kept after a reload.
  await page.reload();
  await expect(settings.getByRole("switch", { name: "Insider scoops" })).toHaveAttribute("aria-checked", "false");
  await expect(settings.getByLabel("Morning brief at")).toHaveValue("07:30");
});
