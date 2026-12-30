import { expect, type Page, test } from "@playwright/test";
import { isLocalSupabase } from "./auth";
import { seedBrief } from "./brief-seed";

/**
 * Today's brief, from rows written the way the ingest writes them (tests/e2e/brief-seed.ts), so no test reads a
 * real feed. The page only ever reads stored rows; the refresh it starts on open is stubbed here.
 */

/** Stubs the refresh the page asks for, recording what it sent. */
async function stubRefresh(page: Page, answer: Record<string, unknown> = { ran: true, ok: true }, delayMs = 600) {
  const calls: unknown[] = [];
  await page.route("**/api/brief/refresh", async (route) => {
    calls.push(route.request().postDataJSON());
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    await route.fulfill({ json: { ...answer, at: new Date().toISOString() } });
  });
  return calls;
}

test.describe("today's brief", () => {
  test.skip(!isLocalSupabase, "seeds the brief through the local Supabase's test writer");
  test.beforeAll(seedBrief);

  test("top stories: Shams's fresh trade first and labeled his, other credits named, official once ESPN lists it", async ({
    page,
  }) => {
    await stubRefresh(page);
    await page.goto("/zh");
    const top = page.getByRole("region", { name: "今日要点" });
    const stories = top.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3 }) });
    // Ranked: the trade Shams broke (first, though it has the lowest score), the fresh injury, the official
    // release, then the trade Marc Stein reports. Headlines the news job translated are in Chinese, the others
    // in their English.
    await expect(stories.locator("h3")).toHaveText([
      "Sources: Lakers land Lauri Markkanen from Jazz for Austin Reaves",
      "勇士斯蒂芬·库里将接受膝盖核磁共振检查",
      "DeMar DeRozan, Nuggets agree to part ways after less than half a season together: Sources",
      "Warriors, Hawks Discussing Jonathan Kuminga Trade",
    ]);
    await expect(stories.locator("h3[lang=en]")).toHaveCount(3);

    // Shams's report is his, not a rumor, and not official yet; the label already says who, once.
    const shams = stories.nth(0);
    await expect(shams.getByText("Shams 报道", { exact: true })).toBeVisible();
    await expect(shams.getByText("传闻", { exact: true })).toHaveCount(0);
    await expect(shams.getByText("官方", { exact: true })).toHaveCount(0);
    await expect(shams.getByText(/首发/)).toHaveCount(0);
    // Its short take: each team's grade with why, the risk, marked as AI opinion.
    const takeZh = shams.getByRole("region", { name: "交易速评" });
    await expect(takeZh).toContainText("据 Shams Charania 报道，湖人送出里夫斯");
    await expect(takeZh.getByRole("listitem")).toHaveText([/^湖人 B\+\s*湖人补上锋线投射/, /^爵士 B\s*爵士拿到/]);
    await expect(takeZh).toContainText("风险马尔卡宁的合同还有两年");
    await expect(takeZh).toContainText("Gemini Helium 根据以上报道生成的 AI 观点");

    const release = stories.nth(2);
    await expect(release.getByText("官方", { exact: true })).toBeVisible();
    await expect(release.getByText("传闻", { exact: true })).toHaveCount(0);
    // ESPN's notes in Chinese, with the Chinese name; every other outlet beside it; who broke it, kept.
    await expect(release).toContainText("裁掉后卫");
    await expect(release.getByRole("link", { name: "德玛尔·德罗赞" }).first()).toBeVisible();
    await expect(release.getByRole("link", { name: "Hoops Rumors" })).toBeVisible();
    await expect(release.getByText("首发：Shams Charania")).toBeVisible();
    await expect(release.locator("h3 a")).toHaveAttribute("href", /nytimes\.com\/athletic\//);

    // Another insider's report names him instead of saying 传闻.
    const trade = stories.nth(3);
    await expect(trade.getByText("据 Marc Stein 报道", { exact: true })).toBeVisible();
    await expect(trade.getByText("传闻", { exact: true })).toHaveCount(0);

    // The injury's line from ESPN's list, in Chinese.
    await expect(stories.nth(1)).toContainText("斯蒂芬·库里");

    // In English, the same tags.
    await page.goto("/en");
    const en = page.getByRole("region", { name: "Top stories" });
    await expect(en.getByText("Reported by Shams", { exact: true })).toBeVisible();
    await expect(en.getByText("Per Marc Stein", { exact: true })).toBeVisible();
    await expect(en.getByText("Official", { exact: true })).toBeVisible();
    await expect(en.getByText("Rumor", { exact: true })).toHaveCount(0);
    await expect(en.getByRole("region", { name: "Trade take" })).toContainText(
      "The Lakers add frontcourt shooting next to Doncic.",
    );
    await expect(en.getByText(/First reported by\s*Shams Charania/)).toBeVisible();
  });

  test("injuries, last night's best, new episodes and X's NBA trends, each with its update time", async ({ page }) => {
    await stubRefresh(page);
    await page.goto("/zh");
    const injuries = page.getByRole("region", { name: "伤病" });
    await expect(injuries.getByText("状态变化")).toBeVisible();
    await expect(injuries.getByRole("link", { name: /斯蒂芬·库里/ }).first()).toBeVisible();

    const best = page.getByRole("region", { name: "昨晚最佳表现" });
    await expect(best.getByRole("listitem").first()).toContainText("卢卡·东契奇");
    await expect(best.getByRole("listitem").first()).toContainText("45");

    const listen = page.getByRole("region", { name: "值得一听/一看" });
    await expect(listen.getByRole("link", { name: /E2E: Knicks Extend KAT/ })).toHaveAttribute(
      "href",
      "https://example.com/e2e/zach-lowe-1.mp3",
    );

    const x = page.getByRole("region", { name: "X 热搜里的 NBA" });
    await expect(x.getByRole("link", { name: "Steph" })).toHaveAttribute("href", "https://x.com/search?q=Steph");

    // Each section says when it was brought up to date, and links to the fuller page.
    for (const name of ["今日要点", "伤病", "交易与签约", "昨晚最佳表现"])
      await expect(page.getByRole("region", { name }).getByText(/更新/).filter({ visible: true })).toBeVisible();
    await page.getByRole("region", { name: "今日要点" }).getByRole("link", { name: "全部新闻" }).click();
    await expect(page).toHaveURL(/\/zh\/news$/);
    await expect(page.getByRole("heading", { level: 1, name: "新闻" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Warriors, Hawks Discussing Jonathan Kuminga Trade" })).toBeVisible();
    await expect(page.getByRole("link", { name: "ESPN 伤病报告" }).first()).toBeVisible();
  });

  test("a brief older than five minutes refreshes on open: the stored one at once, 更新中, then the new time", async ({
    page,
  }) => {
    const calls = await stubRefresh(page, { ran: true, ok: true }, 1_500);
    // Ten minutes on, the brief seeded just now is stale.
    await page.clock.install({ time: Date.now() + 10 * 60_000 });
    await page.goto("/zh");
    const button = page.getByRole("button", { name: "刷新简报" });
    await expect(page.getByRole("region", { name: "今日要点" }).locator("h3").first()).toBeVisible();
    const before = await button.boundingBox();
    await expect(page.getByText("更新中…")).toBeVisible();
    expect(calls).toEqual([{ manual: false }]);
    // Nothing moves while it updates.
    expect(await button.boundingBox()).toEqual(before);
    await expect(page.getByText("更新中…")).toBeHidden({ timeout: 10_000 });
    await expect(page.getByText(/^更新于 \d{1,2}:\d{2}$/)).toBeVisible();
    expect(await button.boundingBox()).toEqual(before);
  });

  test("the refresh button refreshes once a minute at most", async ({ page }) => {
    const calls = await stubRefresh(page, { ran: true, ok: true }, 100);
    await page.goto("/en");
    const button = page.getByRole("button", { name: "Refresh the brief" });
    await expect(page.getByText(/^Updated \d{1,2}:\d{2}/)).toBeVisible();
    expect(calls).toEqual([]);
    await button.click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toEqual({ manual: true });
    await expect(button).toBeEnabled();
    await button.click();
    await page.waitForTimeout(500);
    expect(calls).toHaveLength(1);
  });

  test("commentators: takes grouped by person, Stephen A. Smith first, each with its moment and who it is about", async ({
    page,
  }) => {
    await stubRefresh(page);
    await page.goto("/zh");
    const section = page.getByRole("region", { name: "评论员观点" });
    await expect(section).toBeVisible();
    // By person, the featured voices first; a take the audio didn't attribute is credited to the show.
    await expect(section.getByRole("heading", { level: 3 })).toHaveText([
      "Stephen A. Smith",
      "Brian Windhorst",
      "First Take",
    ]);
    const stephenA = section.getByRole("region", { name: "Stephen A. Smith" });
    await expect(stephenA.getByRole("listitem")).toHaveCount(2);
    const first = stephenA.getByRole("listitem").first();
    await expect(first).toContainText("Stephen A. Smith 称 LeBron James 为“长青史上最佳”");
    await expect(first.locator("blockquote[lang=en]")).toHaveText(
      "“There is no one who has been this great for this long.”",
    );
    // Who it is about, in Chinese, linking to their pages; the show and the moment to listen from.
    await expect(first.getByRole("link", { name: "勒布朗·詹姆斯" })).toHaveAttribute("href", "/zh/players/1966");
    await expect(first.getByRole("link", { name: "76人" })).toHaveAttribute("href", "/zh/teams/20");
    await expect(first).toContainText("First Take");
    await expect(first.getByRole("link", { name: "从 18:35 开始听" })).toHaveAttribute(
      "href",
      "https://example.com/e2e/first-take-1.mp3#t=1115",
    );
    // A take whose quote wasn't heard again has none.
    await expect(stephenA.getByRole("listitem").nth(1).locator("blockquote")).toHaveCount(0);
    await expect(
      section.getByRole("region", { name: "Brian Windhorst" }).getByRole("link", { name: "从 3:38 开始听" }),
    ).toHaveAttribute("href", "https://example.com/e2e/hoop-collective-1.mp3?updated=1#t=218");
    // Marked as AI-generated, with the model; when the job last looked for episodes, and the newest it found
    // (a look that finds nothing new is still a fresh look, not new takes).
    await expect(section).toContainText("Gemini Helium 根据节目音频生成的 AI 摘要");
    await expect(section.getByText(/(刚刚|分钟前)核对 · 最新一期 \d+小时前/).filter({ visible: true })).toBeVisible();
    await expect(section.getByText(/更新/).filter({ visible: true })).toHaveCount(0);

    // In English, the English summaries.
    await page.goto("/en");
    const en = page.getByRole("region", { name: "Commentators" });
    await expect(en.getByRole("region", { name: "Brian Windhorst" })).toContainText(
      "Brian Windhorst argues the Knicks had to accept Karl-Anthony Towns' extension",
    );
    await expect(en.getByRole("link", { name: "Listen from 3:38" })).toBeVisible();
    await expect(en).toContainText("AI summaries of the audio by Gemini Helium");

    // Every take of the week on News.
    await en.getByRole("link", { name: "All takes" }).click();
    await expect(page).toHaveURL(/\/en\/news#commentators$/);
    await expect(page.getByRole("region", { name: "Commentators" }).getByRole("listitem")).toHaveCount(4);
  });

  test("a team's page shows what the commentators said about it", async ({ page }) => {
    await page.goto("/en/teams/18");
    const takes = page.getByRole("region", { name: "What commentators say" });
    await expect(takes).toContainText("Brian Windhorst argues the Knicks had to accept");
    await expect(takes).not.toContainText("LeBron");
    await page.goto("/zh/players/1966");
    await expect(page.getByRole("region", { name: "评论员怎么说" })).toContainText("长青史上最佳");
  });

  test("commentators fit a phone's width, with nothing cut off", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("phone"), "phone layout");
    await stubRefresh(page);
    await page.goto("/zh");
    const section = page.getByRole("region", { name: "评论员观点" });
    await section.scrollIntoViewIfNeeded();
    const box = (await section.boundingBox())!;
    const width = page.viewportSize()!.width;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    for (const item of await section.getByRole("listitem").all()) {
      const b = (await item.boundingBox())!;
      expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });

  test("lays out as a column on phones and beside a rail on desktops", async ({ page }, testInfo) => {
    await stubRefresh(page);
    await page.goto("/en");
    const top = page.getByRole("region", { name: "Top stories" });
    const board = page.getByRole("region", { name: "Around the league today" });
    await expect(top).toBeVisible();
    await expect(board).toBeVisible();
    const [t, b] = [await top.boundingBox(), await board.boundingBox()];
    if (testInfo.project.name.startsWith("phone")) {
      // Greeting, my day, then the top stories, above the scoreboard unless games are on (ESPN's live board:
      // then the scoreboard comes first).
      const myDay = await page.getByRole("region", { name: "My day" }).boundingBox();
      expect(myDay!.y).toBeLessThan(t!.y);
      const live = await board.evaluate((el) => el.classList.contains("order-1"));
      if (live) expect(b!.y).toBeLessThan(t!.y);
      else expect(t!.y).toBeLessThan(b!.y);
    } else {
      // The rail on the right, level with the top stories.
      expect(b!.x).toBeGreaterThan(t!.x + t!.width - 1);
      expect(Math.abs(b!.y - t!.y)).toBeLessThan(2);
    }
  });
});

test.describe("News", () => {
  test.skip(!isLocalSupabase, "seeds the brief through the local Supabase's test writer");
  test.beforeAll(seedBrief);

  test("in Chinese, a translated headline with its summary, marked as AI, the English a tap away", async ({ page }) => {
    await page.goto("/zh/news");
    const top = page.getByRole("region", { name: "今日要点" });
    const curry = top.getByRole("listitem").filter({ hasText: "勇士斯蒂芬·库里将接受膝盖核磁共振检查" });
    await expect(curry.locator("h3[lang=zh-CN] a")).toHaveAttribute("href", /espn\.com\/nba\/story/);
    await expect(curry).toContainText("E2E-ZH-SUMMARY：库里在对阵太阳的比赛中膝盖超伸");
    const original = curry.getByText("Warriors' Stephen Curry to have MRI on hyperextended knee");
    await expect(original).toBeHidden();
    await curry.getByText("AI 翻译").click();
    await expect(original).toBeVisible();
    await expect(curry.getByText("收起原文")).toBeVisible();
    // Not translated yet: in English, as before.
    await expect(
      top.locator("h3[lang=en]").filter({ hasText: "Warriors, Hawks Discussing Jonathan Kuminga Trade" }),
    ).toBeVisible();
    await expect(top).toContainText("中文标题和摘要为 AI 翻译");

    // In English, the English headline only.
    await page.goto("/en/news");
    const en = page.getByRole("region", { name: "Top stories" });
    await expect(
      en.locator("h3").filter({ hasText: "Warriors' Stephen Curry to have MRI on hyperextended knee" }),
    ).toBeVisible();
    await expect(en).not.toContainText("勇士");
    await expect(en.getByText("AI translation")).toHaveCount(0);
  });

  test("contents jump to each section, with counts, clear of the sticky bars", async ({ page }, testInfo) => {
    await page.goto("/zh/news");
    const contents = page.getByRole("navigation", { name: "本页目录" });
    const chips = contents.getByRole("link");
    await expect(chips).toHaveText([/^新闻\s*\d+$/, /^评论员\s*4$/, /^伤病\s*11$/, /^交易签约/, /^节目\s*\d+$/]);
    // Every section streamed in, so none moves the others once a jump lands.
    for (const id of ["top-stories", "commentators", "injuries", "moves", "listen"])
      await expect(page.locator(`#${id}`)).toBeVisible();
    const phone = testInfo.project.name.startsWith("phone");
    for (const [chip, id] of [
      ["伤病", "injuries"],
      ["交易签约", "moves"],
      ["评论员", "commentators"],
      ["节目", "listen"],
      ["新闻", "top-stories"],
    ] as const) {
      await contents.getByRole("link", { name: new RegExp(`^${chip}`) }).click();
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      const section = page.locator(`#${id}`);
      await expect(section).toBeInViewport();
      const top = (await section.boundingBox())!.y;
      if (phone && id !== "listen") {
        // On phones the row stays under the top bar, and the section stops just below it.
        const bar = (await contents.boundingBox())!;
        expect(bar.y).toBeGreaterThanOrEqual(0);
        expect(top).toBeGreaterThanOrEqual(bar.y + bar.height);
        expect(top).toBeLessThan(bar.y + bar.height + 40);
        await expect(contents.getByRole("link", { name: new RegExp(`^${chip}`) })).toHaveAttribute(
          "aria-current",
          "location",
        );
      } else if (id !== "listen") expect(top).toBeLessThan(60);
    }
    // A phone's row scrolls sideways instead of overflowing the page.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );
  });

  test("the injury list shows the first teams, the rest behind 展开全部, and folds again", async ({ page }) => {
    await page.goto("/zh/news");
    const injuries = page.getByRole("region", { name: "伤病名单" });
    const players = injuries.getByRole("link", { name: /·/ });
    // The section streams in after the page: count once it is there.
    await expect(injuries.getByRole("button", { name: "展开全部（11）" })).toBeVisible();
    const shown = await players.filter({ visible: true }).count();
    expect(shown).toBeGreaterThanOrEqual(6);
    expect(shown).toBeLessThan(11);
    await injuries.getByRole("button", { name: "展开全部（11）" }).click();
    await expect(players.filter({ visible: true })).toHaveCount(11);
    await expect(injuries.getByRole("button", { name: "收起" })).toHaveAttribute("aria-expanded", "true");
    await injuries.getByRole("button", { name: "收起" }).click();
    await expect(players.filter({ visible: true })).toHaveCount(shown);
    await expect(injuries.getByRole("button", { name: "展开全部（11）" })).toBeInViewport();
  });
});

test.describe("brief jobs", () => {
  test("refuse without the schedule's secret, and the refresh needs a signed-in reader", async ({
    playwright,
    baseURL,
  }) => {
    const anonymous = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
    expect((await anonymous.post("/api/brief/news")).status()).toBe(401);
    expect((await anonymous.post("/api/brief/news", { headers: { authorization: "Bearer wrong" } })).status()).toBe(
      401,
    );
    // The one schedule and the cache warming refuse the same way.
    for (const path of ["/api/tick", "/api/warm"]) {
      expect((await anonymous.post(path)).status(), path).toBe(401);
      expect((await anonymous.post(path, { headers: { authorization: "Bearer wrong" } })).status(), path).toBe(401);
    }
    const refresh = await anonymous.post("/api/brief/refresh", { maxRedirects: 0 });
    expect(refresh.status(), await refresh.text()).toBe(401);
    await anonymous.dispose();
  });
});
