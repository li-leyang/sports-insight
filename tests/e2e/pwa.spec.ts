import { expect, type Page, test } from "@playwright/test";

/** Waits until the service worker runs this page (it takes over open pages as soon as it is installed). */
async function controlledBySw(page: Page) {
  await page.waitForFunction(async () => {
    await navigator.serviceWorker.ready;
    return navigator.serviceWorker.controller !== null;
  });
}

/** Every address in the service worker's caches, by cache. */
async function cachedUrls(page: Page): Promise<Record<string, string[]>> {
  return page.evaluate(async () => {
    const result: Record<string, string[]> = {};
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      result[name] = (await cache.keys()).map((request) => new URL(request.url).pathname + new URL(request.url).search);
    }
    return result;
  });
}

test.describe("installable app", () => {
  test("links a manifest in the page's language, with its icons", async ({ page, request }) => {
    for (const [locale, today, tagline] of [
      ["en", "Today", "All-in-one platform for NBA reporters"],
      ["zh", "今日速览", "NBA 记者一站式平台"],
    ]) {
      await page.goto(`/${locale}/login`);
      const href = await page.locator('link[rel="manifest"]').getAttribute("href");
      expect(href).toBe(`/${locale}/manifest.webmanifest`);
      const response = await request.get(href!);
      expect(response.headers()["content-type"]).toContain("application/manifest+json");
      const manifest = await response.json();
      expect(manifest).toMatchObject({
        id: "/",
        name: "NBA Journalist Insight",
        short_name: "NBA Insight",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#05070f",
        theme_color: "#05070f",
        description: tagline,
      });
      expect(manifest.shortcuts.map((s: { name: string; url: string }) => [s.name, s.url])[0]).toEqual([today, "/"]);
      const icons: { src: string; purpose?: string }[] = [
        ...manifest.icons,
        ...manifest.shortcuts.flatMap((s: { icons: unknown[] }) => s.icons),
      ];
      expect(icons.some((i) => i.purpose === "maskable")).toBe(true);
      for (const icon of icons) {
        const file = await request.get(icon.src);
        expect(file.status(), icon.src).toBe(200);
        expect(file.headers()["content-type"]).toBe("image/png");
      }
    }
  });

  test("is ready for the iPhone home screen", async ({ page, request }) => {
    await page.goto("/en/login");
    const meta = (name: string) => page.locator(`meta[name="${name}"]`).getAttribute("content");
    expect(await meta("apple-mobile-web-app-title")).toBe("NBA Insight");
    expect(await meta("mobile-web-app-capable")).toBe("yes");
    expect(await meta("apple-mobile-web-app-status-bar-style")).toBe("black-translucent");
    expect(await meta("viewport")).toContain("viewport-fit=cover");
    expect(await meta("theme-color")).toBe("#05070f");

    const touchIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
    expect((await request.get(touchIcon!)).headers()["content-type"]).toBe("image/png");
    const splashes = await page
      .locator('link[rel="apple-touch-startup-image"]')
      .evaluateAll((links) => links.map((l) => l.getAttribute("href")!));
    expect(splashes.length).toBeGreaterThanOrEqual(10);
    for (const splash of splashes) expect((await request.get(splash)).status(), splash).toBe(200);
  });

  test("the light theme gets the iPhone status bar with dark text", async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "si-theme", value: "light", url: baseURL! }]);
    await page.goto("/en/login");
    await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveAttribute(
      "content",
      "default",
    );
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#f3f5fa");
  });

  test("the offline page is public and in both languages", async ({ page }) => {
    await page.goto("/en/offline");
    await expect(page).toHaveURL(/\/en\/offline$/);
    await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
    await page.goto("/zh/offline");
    await expect(page.getByRole("heading", { name: "当前没有网络" })).toBeVisible();
  });
});

test.describe("service worker", () => {
  test("registers, and shows the offline page in her language when there is no connection", async ({
    page,
    context,
  }) => {
    await page.goto("/en/login");
    await controlledBySw(page);
    expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toMatch(/\/sw\.js$/);

    await context.setOffline(true);
    await page.goto("/en/calendar");
    await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
    // At the address she opened, so trying again opens that page.
    await expect(page).toHaveURL(/\/en\/calendar$/);
    await page.goto("/zh/teams/9");
    await expect(page).toHaveURL(/\/zh\/teams\/9$/);
    await expect(page.getByRole("heading", { name: "当前没有网络" })).toBeVisible();

    await expect(page.getByRole("button", { name: "重试" })).toBeVisible();

    // Back online, it opens the page she wanted by itself (here, signed out: sign in first).
    await context.setOffline(false);
    await expect(page).toHaveURL(/\/zh\/login\?next=%2Fzh%2Fteams%2F9$/);
  });

  test("signed out, stores only build files and the offline pages, never sign-in pages or data", async ({ page }) => {
    await page.goto("/en/login");
    await controlledBySw(page);
    // Pages and sign-in requests while the worker is in charge.
    await page.goto("/zh/login?next=%2Fzh%2Fcalendar");
    await page.goto("/en/auth/callback?token_hash=not-a-real-token&type=email");
    await page.goto("/en/calendar");
    await expect(page).toHaveURL(/\/en\/login/);

    const caches = await cachedUrls(page);
    const names = Object.keys(caches).sort();
    expect(names).toHaveLength(2);
    expect(names[0]).toMatch(/^offline-/);
    // This deploy's build files (each deploy has its own; tests/e2e/offline.spec.ts keeps signed-in pages).
    expect(names[1]).toBe(names[0].replace(/^offline-/, "static-"));
    expect(caches[names[0]].sort()).toEqual(["/en/offline", "/zh/offline"]);
    expect(caches[names[1]].length).toBeGreaterThan(0);
    for (const url of caches[names[1]]) expect(url).toMatch(/^\/_next\/static\//);

    // The sign-in pages always come from the server.
    const login = await page.goto("/en/login");
    expect(login?.fromServiceWorker()).toBe(true);
    expect(login?.headers()["cache-control"] ?? "").not.toMatch(/immutable/);
  });

  test("a new deploy's worker waits for the page, which compares versions", async ({ page }) => {
    await page.goto("/en/login");
    await controlledBySw(page);
    const version = await page.evaluate(
      () =>
        new Promise<string>((resolve) => {
          const channel = new MessageChannel();
          channel.port1.onmessage = (event) => resolve(event.data);
          navigator.serviceWorker.controller!.postMessage({ type: "GET_VERSION" }, [channel.port2]);
        }),
    );
    // The release and build time ("0.1.1-dev+2026-12-29T01:50:17.745Z"), so even a redeploy is a new worker.
    expect(version).toMatch(/^\d+\.\d+\.(\d+|x)(-dev)?\+\d{4}-\d\d-\d\dT[\d:.]+Z$/);
    expect(version).not.toBe("__APP_VERSION__");
    // The worker named after this build is the one the page shows; no update toast.
    await expect(page.getByText("A new version is ready")).toHaveCount(0);
  });
});
