import { expect, type Page, test } from "@playwright/test";
import { adminClient, ensureAccount, signIn } from "./auth";

/**
 * Offline mode, with Playwright's offline switch: her next game saved for offline from the Prep tab (her prep,
 * both rosters and their player pages, Today), opened with no connection and marked with when it was saved; a
 * saved game from an older deploy saved again once the app is online, so no old app shell outlives a deploy; and
 * signing out (or another account signing in) wiping it all. What is kept, for how long, and the routing of each
 * request are unit tested (tests/unit/service-worker.test.ts). Each device has its own accounts; the tests in
 * this file run in order.
 */
test.describe.configure({ mode: "serial" });

let device = "";
let userId = "";
let email = "";
let gameId = "";

const MARKER = "离线标记";
const SAVED_BANNER = /^离线模式 - 显示的是 .+ 时保存的内容/;

test.beforeEach(async ({ page }, testInfo) => {
  device = testInfo.project.name.split(" ")[0];
  email = `e2e-offline-${device}@example.test`;
  userId = await ensureAccount(email);
  await signIn(page, email, "/zh");
});

test.afterEach(async ({ context }) => {
  await context.setOffline(false);
});

/** Waits until the service worker runs this page. */
async function controlledBySw(page: Page) {
  await page.waitForFunction(async () => {
    await navigator.serviceWorker.ready;
    return navigator.serviceWorker.controller !== null;
  });
}

/** Asks the page's service worker something, as the app does (src/features/pwa/offline-worker.ts). */
function ask<T>(page: Page, message: Record<string, unknown>): Promise<T> {
  return page.evaluate(
    (msg) =>
      new Promise<T>((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = (event) => resolve(event.data as T);
        navigator.serviceWorker.controller!.postMessage(msg, [channel.port2]);
      }),
    message,
  );
}

interface Status {
  games: Record<string, { pages: { key: string; saved: boolean }[] }>;
}

/** The caches holding kept pages (one per account). */
const keptCaches = (page: Page) =>
  page.evaluate(async () => (await caches.keys()).filter((name) => name.startsWith("pages-")));

/** The banner a kept copy shows. */
const savedBanner = (page: Page) => page.getByRole("status").filter({ hasText: SAVED_BANNER });

/** Her next Lakers game, covered, with a prep she wrote for it. */
async function coverNextGameWithPrep(page: Page) {
  const admin = adminClient();
  for (const table of ["pregame_preps", "my_games"]) {
    expect((await admin.from(table).delete().eq("user_id", userId)).error).toBeNull();
  }
  await page.goto("/en/teams/13");
  const link = page.getByRole("link", { name: /^Pregame prep for / }).first();
  await expect(link).toBeAttached();
  gameId = (await link.getAttribute("href"))!.split("/").pop()!;
  expect((await admin.from("my_games").insert({ user_id: userId, game_id: gameId, team_id: "13" })).error).toBeNull();
  const prep = await admin.from("pregame_preps").insert({
    user_id: userId,
    game_id: gameId,
    inputs: { length: "2:30", tone: "studio", toneNote: "", interviewees: ["homeBeat"], notes: "" },
    status: "done",
    content: `# 赛前深度研究简报\n\n## 伤病报告与出战状态\n\n${MARKER}：${device} 的准备稿。\n`,
    provider: "gemini",
    model: "gemini-e2e",
    web_search: false,
    finished_at: new Date().toISOString(),
  });
  expect(prep.error).toBeNull();
}

/** "保存离线" on the Prep tab (it may have started by itself for a game this close), until it is saved. */
async function saveForOffline(page: Page) {
  await page.goto("/zh/prep");
  await controlledBySw(page);
  const card = page.getByRole("region", { name: "离线使用" });
  await expect(card.getByRole("listitem").first()).toBeVisible();
  const status = card.getByRole("status");
  const save = card.getByRole("button", { name: "保存离线" });
  await expect(save.or(card.getByRole("button", { name: "更新" }))).toBeVisible();
  if (await save.isEnabled()) await save.click();
  await expect(status).toHaveText(/^正在保存 \d+\/\d+…$|^已于 .+ 保存离线$/);
  await expect(status).toHaveText(/^已于 .+ 保存离线$/, { timeout: 240_000 });
  await expect(card.getByRole("listitem").filter({ hasText: "赛前准备" })).toBeVisible();
  await expect(card.getByRole("listitem").filter({ hasText: /\d+ 名球员/ })).toBeVisible();
}

test("a saved game's prep and player pages open with no connection, marked with when they were saved", async ({
  page,
  context,
}) => {
  test.setTimeout(360_000);
  await coverNextGameWithPrep(page);
  await saveForOffline(page);
  const status = await ask<Status>(page, { type: "OFFLINE_STATUS" });
  const pages = status.games[`${gameId}:zh`].pages;
  expect(pages.every((p) => p.saved)).toBe(true);
  const player = pages.find((p) => p.key.startsWith("/zh/players/"))!.key;

  await context.setOffline(true);

  // Her prep, from the Prep tab as she opens it, with writing off until the connection is back.
  await page.goto("/zh/prep");
  await expect(savedBanner(page)).toBeVisible();
  await expect(page.getByText(`${MARKER}：${device} 的准备稿。`)).toBeVisible();
  await expect(page.getByRole("button", { name: "重新生成" })).toBeDisabled();
  await expect(page.getByText("生成准备稿需要联网。")).toBeVisible();
  await expect(page.getByRole("region", { name: "离线使用" }).getByRole("button", { name: "更新" })).toBeDisabled();

  // A player on one of the rosters, with his headshot.
  await page.goto(player);
  await expect(savedBanner(page)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const headshot = page.locator('img[sizes="384px"]');
  if (await headshot.count()) {
    await expect.poll(() => headshot.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(1);
  }

  // In-app navigation with no connection lands on the kept copy too: Today.
  await page
    .getByRole("navigation", { name: "Main" })
    .filter({ visible: true })
    .getByRole("link", { name: "今日速览" })
    .click();
  await expect(page).toHaveURL(/\/zh$/);
  await expect(savedBanner(page)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // A page she never kept: the offline page, which leads to what she saved.
  await page.goto("/zh/calendar");
  await expect(page.getByRole("heading", { name: "当前没有网络" })).toBeVisible();
  await page.getByRole("link", { name: "赛前准备", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/zh/prep\\?game=${gameId}$`));
  await expect(page.getByText(`${MARKER}：${device} 的准备稿。`)).toBeVisible();

  // Back online, pages come from the network again, with no banner.
  await context.setOffline(false);
  await page.goto("/zh/prep");
  await expect(page.getByText(`${MARKER}：${device} 的准备稿。`)).toBeVisible();
  await expect(savedBanner(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.dataset.offlineSaved)).toBeUndefined();
});

test("a game saved under an older deploy is saved again once the app is online, never left on the old shell", async ({
  page,
  context,
}) => {
  test.setTimeout(360_000);
  // Each test has a browser of its own: saved again here (the game and prep are the first test's).
  await saveForOffline(page);
  const version = await ask<string>(page, { type: "GET_VERSION" });

  // As a deploy ago: every kept page from another build, the Prep tab an old app shell.
  await page.evaluate(async () => {
    const name = (await caches.keys()).find((n) => n.startsWith("pages-"))!;
    const cache = await caches.open(name);
    const meta = await (await cache.match("/__offline/meta"))!.json();
    for (const page of Object.values(meta.pages) as { build: string }[]) page.build = "0.0.1+2026-01-01T00:00:00.000Z";
    await cache.put("/__offline/meta", new Response(JSON.stringify(meta)));
    await cache.put(
      "/zh/prep",
      new Response("<!DOCTYPE html><html><body><h1>Old app shell</h1></body></html>", {
        headers: { "content-type": "text/html; charset=utf-8", "x-offline-saved-at": "2026-01-01T00:00:00.000Z" },
      }),
    );
  });
  await context.setOffline(true);
  await page.goto("/zh/prep");
  await expect(page.getByRole("heading", { name: "Old app shell" })).toBeVisible();

  // Online, opening the app saves the game again under this deploy.
  await context.setOffline(false);
  await page.goto("/zh");
  await controlledBySw(page);
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const name = (await caches.keys()).find((n) => n.startsWith("pages-"))!;
          const meta = await (await (await caches.open(name)).match("/__offline/meta"))!.json();
          return [...new Set((Object.values(meta.pages) as { build: string }[]).map((p) => p.build))];
        }),
      { timeout: 240_000, intervals: [1000] },
    )
    .toEqual([version]);

  await context.setOffline(true);
  await page.goto("/zh/prep");
  await expect(savedBanner(page)).toBeVisible();
  await expect(page.getByText(`${MARKER}：${device} 的准备稿。`)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Old app shell" })).toHaveCount(0);
});

test("signing out wipes what was kept, and the next account never sees it", async ({ page, context }) => {
  // Kept under her account (the pages she opens are kept too, once the worker knows who she is).
  await page.goto("/zh/prep");
  await controlledBySw(page);
  await page.goto("/zh/prep");
  await expect.poll(() => keptCaches(page)).toHaveLength(1);
  const hers = (await keptCaches(page))[0];

  await page.getByLabel(email).filter({ visible: true }).click();
  await page.getByRole("button", { name: "退出登录" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/zh\/login/);
  await expect.poll(() => keptCaches(page)).toEqual([]);

  // Nothing of hers opens offline now, and the offline page lists nothing saved.
  await context.setOffline(true);
  await page.goto("/zh/prep");
  await expect(page.getByRole("heading", { name: "当前没有网络" })).toBeVisible();
  await expect(page.getByText("已保存离线")).toHaveCount(0);
  // Back online, the offline page opens the page she asked for by itself: signed out, the sign-in page.
  await context.setOffline(false);
  await expect(page).toHaveURL(/\/zh\/login\?next=/);

  // Her pages kept again, then her session simply gone (no sign-out): another account signs in on the phone.
  await signIn(page, email, "/zh");
  await page.goto("/zh/prep");
  await page.goto("/zh/prep");
  await expect.poll(() => keptCaches(page)).toEqual([hers]);
  await context.clearCookies();
  const other = `e2e-offline-other-${device}@example.test`;
  await ensureAccount(other);
  await signIn(page, other, "/zh");
  await page.goto("/zh/prep");
  await page.goto("/zh/prep");
  await expect.poll(() => keptCaches(page)).toHaveLength(1);
  expect(await keptCaches(page)).not.toContain(hers);
  await context.setOffline(true);
  await page.goto("/zh/prep");
  await expect(savedBanner(page)).toBeVisible();
  await expect(page.getByText(`${MARKER}：${device} 的准备稿。`)).toHaveCount(0);
});
