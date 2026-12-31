import { expect, test } from "@playwright/test";
import { isLocalSupabase } from "./auth";
import { seedTrends, TRADE_SUMMARY } from "./trends-seed";

/**
 * Trending's lead card: the hot lists' trends as the news job ranked and explained them (brief_state
 * "trend-digest"). The seeded tests use a digest written the way the job writes it (tests/e2e/trends-seed.ts);
 * the last one reads whatever the job last stored, so it checks today's real trends.
 */

test.describe("top trends, seeded", () => {
  test.skip(!isLocalSupabase, "seeds the digest through the local Supabase's test writer");
  test.beforeAll(seedTrends);

  test("shows the first ten with what happened, marked AI, and the rest behind show more", async ({ page }) => {
    await page.goto("/zh/trending");
    const card = page.getByTestId("top-trends");
    await expect(card.getByRole("heading", { level: 2, name: "重点热搜" })).toBeVisible({ timeout: 30_000 });
    const rows = card.getByTestId("top-trend");
    await expect(rows.filter({ visible: true })).toHaveCount(10);

    // The trade: its hottest words as the list has them, every list it is on, and the summary marked AI.
    const trade = rows.first();
    await expect(trade.getByRole("link", { name: "追梦结束14年勇士生涯" })).toHaveAttribute(
      "href",
      "https://example.test/douyin/1",
    );
    await expect(trade).toContainText("抖音热榜 第1");
    await expect(trade).toContainText("虎扑 NBA 第1 · 1.3万 回复");
    await expect(trade.getByTestId("trend-summary")).toHaveText(`AI 摘要${TRADE_SUMMARY.zh}`);
    // The other lists' own words, a tap away.
    const also = trade.getByRole("link", { name: /奇才将浓眉交易到勇士/ });
    await expect(also).toBeHidden();
    await trade.getByText("另有 3 条相关").click();
    await expect(also).toBeVisible();
    await expect(trade.getByRole("link", { name: "勇士", exact: true })).toHaveAttribute("href", "/zh/teams/9");

    // Nothing in the site's sources explains it: said so, not guessed, and not marked AI.
    const sixers = rows.nth(2);
    await expect(sixers.getByTestId("trend-unclear")).toHaveText("本站来源暂无相关报道，上榜原因尚不明确。");
    await expect(sixers.getByTestId("trend-summary")).toHaveCount(0);

    // The rest, low-signal last, behind show more.
    const birthday = card.getByRole("link", { name: /詹姆斯正式迈入42岁/ });
    await expect(birthday).toBeHidden();
    await card.getByRole("button", { name: "展开其余 2 条" }).click();
    await expect(rows.filter({ visible: true })).toHaveCount(12);
    await expect(birthday).toBeVisible();
    await card.getByRole("button", { name: "收起" }).click();
    await expect(rows.filter({ visible: true })).toHaveCount(10);
  });

  test("reads in English for English readers", async ({ page }) => {
    await page.goto("/en/trending");
    const card = page.getByTestId("top-trends");
    await expect(card.getByRole("heading", { level: 2, name: "Top trends" })).toBeVisible({ timeout: 30_000 });
    const trade = card.getByTestId("top-trend").first();
    // The original words stay as the list has them; the summary is in English.
    await expect(trade.getByRole("link", { name: "追梦结束14年勇士生涯" })).toBeVisible();
    await expect(trade.getByTestId("trend-summary")).toHaveText(`AI summary${TRADE_SUMMARY.en}`);
    await expect(trade).toContainText("Hupu NBA #1 · 13.2K replies");
    await expect(card.getByRole("button", { name: "Show the other 2" })).toBeVisible();
  });
});

test.describe("top trends, as last stored", () => {
  test("a short list first, Hupu's own trends capped, every summary marked AI", async ({ page }) => {
    await page.goto("/zh/trending");
    await expect(page.getByRole("heading", { level: 1, name: "热搜" })).toBeVisible();
    const card = page.getByTestId("top-trends");
    // Before the news job's first scheduled run there is no digest, and no card.
    await page.getByRole("heading", { level: 2 }).first().waitFor({ timeout: 30_000 });
    test.skip((await card.count()) === 0, "the news job hasn't stored a digest yet");
    const rows = card.getByTestId("top-trend").filter({ visible: true });
    const shown = await rows.count();
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThanOrEqual(10);
    // At most four of the first trends are only on Hupu's board.
    let hupuOnly = 0;
    for (let i = 0; i < shown; i++) {
      const places = await rows.nth(i).locator("p").first().innerText();
      if (/^虎扑 NBA/.test(places.trim()) && !/抖音|B站|百度|头条|X |Google|Bluesky|Reddit/.test(places)) hupuOnly++;
    }
    expect(hupuOnly).toBeLessThanOrEqual(4);
    // A summary is always marked AI, and every row says what happened or that it is unclear, or waits for one.
    for (const s of await card.getByTestId("trend-summary").all()) await expect(s).toContainText(/^AI 摘要./);
  });
});
