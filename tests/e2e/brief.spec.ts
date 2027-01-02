import { expect, type Page, test } from "@playwright/test";
import { isLocalSupabase } from "./auth";
import { seedBrief } from "./brief-seed";
import { test as ownTest } from "./own-account";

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
    await expect(injuries.getByText("近 48 小时变化")).toBeVisible();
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
    await expect(page.getByRole("link", { name: "完整伤病名单（11）" })).toHaveAttribute("href", "/zh/injuries");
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
    // Stored as the model wrote it, with English names; shown with the site's Chinese ones (the commentator's stays).
    await expect(first).toContainText("Stephen A. Smith 称勒布朗·詹姆斯为“长青史上最佳”");
    await expect(stephenA.getByRole("listitem").nth(1)).toContainText(
      "Stephen A. Smith 担心76人的阵容深度，但预测只要乔尔·恩比德恢复七成状态，76人就能夺冠。",
    );
    await expect(section.getByRole("region", { name: "Brian Windhorst" })).toContainText(
      "Brian Windhorst 认为尼克斯必须接受卡尔-安东尼·唐斯的续约，因为唐斯的身价只升不降。",
    );
    await expect(section).not.toContainText("LeBron James");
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
    for (const [path, name] of [
      ["/zh", "评论员观点"],
      ["/en", "Commentators"],
    ]) {
      await page.goto(path);
      const section = page.getByRole("region", { name });
      await section.scrollIntoViewIfNeeded();
      const box = (await section.boundingBox())!;
      const width = page.viewportSize()!.width;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      // Each take, and everything in it, inside its box: the longest line under a take (The Stephen A. Smith Show, three
      // days ago, over an hour in) keeps its moment to listen from whole.
      const items = section.getByRole("listitem");
      await expect(items.getByRole("link", { name: /^(从 1:02:18 开始听|Listen from 1:02:18)$/ })).toBeVisible();
      for (const item of await items.all()) {
        const b = (await item.boundingBox())!;
        expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width);
        const spill = await item.evaluate((li) => {
          const edge = li.getBoundingClientRect().right;
          return [...li.querySelectorAll("a, span, p")]
            .filter((el) => el.getBoundingClientRect().right > edge + 0.5)
            .map((el) => el.textContent);
        });
        expect(spill, `${path}: past the take's edge`).toEqual([]);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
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
      } else if (id !== "listen") {
        // At the top, unless the page ends first: on a tall screen the last row of cards can't scroll that far.
        const atEnd = await page.evaluate(
          () => Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 1,
        );
        if (!atEnd) expect(top, id).toBeLessThan(60);
      }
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

/** Today's cards, each with its fold button (the scoreboard has no section of its own in the brief seed). */
const TODAY_CARDS = [
  "今日要点",
  "评论员观点",
  "伤病",
  "交易与签约",
  "昨晚最佳表现",
  "值得一听/一看",
  "X 热搜里的 NBA",
  "今日联盟赛况",
];

test.describe("Today's cards fold", () => {
  test.skip(!isLocalSupabase, "seeds the brief through the local Supabase's test writer");
  test.beforeAll(seedBrief);

  test("every card folds to its header and a line, stays folded across visits, and nothing moves on load", async ({
    page,
  }, testInfo) => {
    await stubRefresh(page);
    await page.goto("/zh");
    const phone = testInfo.project.name.startsWith("phone");
    for (const name of TODAY_CARDS) {
      const button = page.getByRole("region", { name, exact: true }).getByRole("button", { name: `收起${name}` });
      await expect(button, name).toHaveAttribute("aria-expanded", "true");
      // A 44-pixel target on phones.
      if (phone) expect((await button.boundingBox())!.height, name).toBeGreaterThanOrEqual(44);
    }

    const injuries = page.getByRole("region", { name: "伤病", exact: true });
    const fold = injuries.getByRole("button", { name: "收起伤病" });
    const body = page.locator(`[id="${await fold.getAttribute("aria-controls")}"]`);
    await expect(body).toBeVisible();
    const tall = (await injuries.boundingBox())!.height;
    // From the keyboard too.
    await fold.focus();
    await page.keyboard.press("Enter");
    const unfold = injuries.getByRole("button", { name: "展开伤病" });
    await expect(unfold).toHaveAttribute("aria-expanded", "false");
    await expect(body).toBeHidden();
    await expect(injuries.getByText(/^\d+ 条变化 · 你的比赛 \d+ 人伤停$/)).toBeVisible();
    expect((await injuries.boundingBox())!.height).toBeLessThan(Math.min(tall, 140));
    await page.getByRole("region", { name: "昨晚最佳表现" }).getByRole("button", { name: "收起昨晚最佳表现" }).click();
    // The top stories' line is a long English headline.
    await page.getByRole("button", { name: "收起今日要点" }).click();

    // Next visit: folded from the server's first paint, so nothing moves.
    await page.addInitScript(() => {
      (window as unknown as { shifts: number }).shifts = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[])
          if (!e.hadRecentInput) (window as unknown as { shifts: number }).shifts += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    const html = await (await page.request.get("/zh")).text();
    expect(html).toContain('aria-label="展开伤病"');
    await page.reload();
    await expect(unfold).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("button", { name: "展开昨晚最佳表现" })).toBeVisible();
    await expect(page.getByRole("button", { name: "展开今日要点" })).toBeVisible();
    // Folded in Chinese, its line is the digest's first bullet, not an English headline.
    await expect(
      page.getByRole("region", { name: "今日要点" }).getByText(/^4 条要点 · E2E-DIGEST：库里膝盖超伸/),
    ).toBeVisible();
    await page.waitForTimeout(1_000);
    expect(await page.evaluate(() => (window as unknown as { shifts: number }).shifts)).toBeLessThan(0.01);

    // Folded, a long line truncates instead of widening the page.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );

    // Unfolded again, and remembered so.
    await unfold.click();
    await expect(body).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "收起伤病" })).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("button", { name: "展开昨晚最佳表现" })).toBeVisible();
  });

  test("on the narrowest phone every card's header fits: its stamp gives way, the page never scrolls sideways", async ({
    page,
  }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("phone"), "phone layout");
    await stubRefresh(page);
    // An iPhone SE: the title, the stamp, the link and the chevron share the least room.
    await page.setViewportSize({ width: 320, height: 700 });
    for (const path of ["/en", "/zh"]) {
      await page.goto(path);
      await expect(page.getByRole("region", { name: path === "/en" ? "Top stories" : "今日要点" })).toBeVisible();
      // Every card streamed in.
      await page.waitForLoadState("networkidle");
      const wide = await page.evaluate(() => {
        // What widens it, if anything: the innermost boxes whose hiding narrows the page.
        const width = () => document.documentElement.scrollWidth;
        const base = width();
        const culprits: string[] = [];
        const walk = (el: Element) => {
          let deeper = false;
          for (const child of el.children as HTMLCollectionOf<HTMLElement>) {
            const display = child.style.display;
            child.style.display = "none";
            const narrower = width() < base;
            child.style.display = display;
            if (narrower) {
              deeper = true;
              if (!walk(child))
                culprits.push(
                  `<${child.tagName.toLowerCase()} class="${child.className}"> "${child.textContent?.slice(0, 60)}"`,
                );
            }
          }
          return deeper;
        };
        if (base > 320) walk(document.body);
        return { base, culprits };
      });
      expect(wide.base, `${path}: ${wide.culprits.join("; ")}`).toBeLessThanOrEqual(320);
      for (const button of await page.locator("main [role=region] button[aria-expanded][aria-controls]").all()) {
        const box = (await button.boundingBox())!;
        expect(box.x + box.width, `${path}: ${await button.getAttribute("aria-label")}`).toBeLessThanOrEqual(320);
      }
    }
  });

  test.describe("away from the server's zone", () => {
    // The server runs in UTC; she reads in Beijing, so any time the server and her browser format apart shows.
    test.use({ timezoneId: "Asia/Shanghai" });

    test("hydrates with no console error, folded or not, in either language", async ({ page, context, baseURL }) => {
      await stubRefresh(page);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
      page.on("console", (m) => {
        // A logo the network didn't serve is the network's; anything else the page logs is a bug.
        if (/^Failed to load resource/.test(m.text())) return;
        if (m.type() === "error" || /hydrat/i.test(m.text())) errors.push(`${m.type()}: ${m.text()}`);
      });
      const ids = ["commentators", "injuries", "last-night", "listen", "moves", "scores", "top-stories", "x-trends"];
      for (const folded of [false, true]) {
        if (folded) await context.addCookies([{ name: "si-folded", value: ids.join("."), url: baseURL! }]);
        for (const path of ["/zh", "/en"]) {
          await page.goto(path);
          const title = path === "/zh" ? "今日要点" : "Top stories";
          const button = page
            .getByRole("region", { name: title, exact: true })
            .getByRole("button", { name: /^(收起|展开|Collapse|Expand)/ });
          await expect(button).toHaveAttribute("aria-expanded", String(!folded));
          // Hydrated: the button answers a tap (then put back).
          await button.click();
          await expect(button).toHaveAttribute("aria-expanded", String(folded));
          await button.click();
          await expect(button).toHaveAttribute("aria-expanded", String(!folded));
          await page.waitForLoadState("networkidle");
          expect(errors, `${path}, ${folded ? "folded" : "unfolded"}`).toEqual([]);
        }
      }
    });
  });
});

test.describe("Injuries", () => {
  test.skip(!isLocalSupabase, "seeds the brief through the local Supabase's test writer");
  test.beforeAll(seedBrief);

  ownTest(
    "Today lists her games' injuries and the league's changes, old status to new, then links to the full list",
    async ({ page, account }) => {
      await stubRefresh(page);
      // Before she covers a game: a hint, and the changes.
      await page.goto("/zh");
      const card = page.getByRole("region", { name: "伤病", exact: true });
      const mine = card.getByRole("region", { name: "你的比赛" });
      await expect(mine).toContainText("选好要跟的比赛");

      // She covers the Lakers' next game: both teams' lists.
      await page.goto("/en/teams/13");
      const link = page.getByRole("link", { name: /^Pregame prep for / }).first();
      await expect(link).toBeAttached();
      const gameId = (await link.getAttribute("href"))!.split("/").pop()!;
      expect(
        (await account.admin.from("my_games").insert({ user_id: account.id, game_id: gameId, team_id: "13" })).error,
      ).toBeNull();
      await page.goto("/zh");
      await expect(mine.getByText("湖人", { exact: true })).toBeVisible();
      await expect(mine.getByRole("link", { name: /卢卡·东契奇/ })).toBeVisible();
      await expect(mine.getByRole("link", { name: /奥斯汀·里夫斯/ })).toBeVisible();

      // The changes: her game's team first, each with its kind and old -> new; a flicker is no change.
      const changes = card.getByRole("region", { name: "近 48 小时变化" });
      const rows = changes.getByRole("listitem");
      await expect(rows.first()).toContainText("卢卡·东契奇");
      await expect(rows.first()).toContainText("新增");
      await expect(changes.getByRole("listitem").filter({ hasText: "乔纳森·库明加" })).toContainText(
        /降级.*每日观察 →\s*缺阵/,
      );
      await expect(changes.getByRole("listitem").filter({ hasText: "扬尼斯·阿德托昆博" })).toContainText(
        /移出.*→\s*移出名单/,
      );
      await expect(changes).not.toContainText("卡鲁索");
      // The history is younger than the window: it says so.
      await expect(changes.getByText(/变化从 .+ 开始记录/)).toBeVisible();
      await card.getByRole("link", { name: "完整伤病名单（11）" }).click();
      await expect(page).toHaveURL(/\/zh\/injuries$/);
    },
  );

  test("the full list: every team, a search by team or player in either language, its changes, not in the menus", async ({
    page,
  }) => {
    await page.goto("/zh/injuries");
    await expect(page.getByRole("heading", { level: 1, name: "完整伤病名单" })).toBeVisible();
    const count = page.getByText(/^\d+ 人 · \d+ 支球队$/);
    await expect(count).toHaveText("11 人 · 5 支球队");
    await expect(page.getByRole("link", { name: "ESPN 伤病报告" })).toHaveAttribute(
      "href",
      "https://www.espn.com/nba/injuries",
    );
    await expect(page.getByText(/更新 · ESPN/).first()).toBeVisible();

    const search = page.getByRole("searchbox", { name: "搜索球队或球员" });
    await search.fill("库里");
    await expect(count).toHaveText("1 人 · 1 支球队");
    await expect(page.getByRole("listitem", { name: "勇士" })).toContainText("斯蒂芬·库里");
    // English names find Chinese ones, without accents.
    await search.fill("doncic");
    await expect(page.getByRole("listitem", { name: "湖人" }).getByRole("link", { name: /卢卡·东契奇/ })).toBeVisible();
    // A team's name shows its whole list.
    await search.fill("76人");
    await expect(count).toHaveText("3 人 · 1 支球队");
    await search.fill("");
    await page.getByRole("combobox", { name: "球队" }).selectOption({ label: "勇士" });
    await expect(count).toHaveText("2 人 · 1 支球队");
    await search.fill("zzz");
    await expect(page.getByText("名单上没有符合的球员。")).toBeVisible();

    // The changes of the last two days, newest first.
    const changes = page.getByRole("region", { name: "近 48 小时变化" });
    await expect(changes.getByRole("listitem").first()).toContainText("斯蒂芬·库里");
    await expect(changes).toContainText("杰森·塔图姆");

    // Not in the menus: reached from Today and News.
    for (const nav of await page.getByRole("navigation").all())
      await expect(nav.locator('a[href$="/injuries"]')).toHaveCount(0);
  });
});

test.describe("今日要点's digest", () => {
  test.skip(!isLocalSupabase, "seeds the brief through the local Supabase's test writer");
  test.beforeAll(seedBrief);

  test("a few AI bullets on top, marked with their time, each linking to its story; in English in English", async ({
    page,
  }) => {
    await stubRefresh(page);
    await page.goto("/zh");
    const digest = page.getByRole("region", { name: "今日要点" }).getByRole("region", { name: "要点速览" });
    await expect(digest).toContainText(/AI 摘要\s*·\s*\d+分钟前/);
    await expect(digest.getByRole("listitem")).toHaveCount(2);
    const first = digest.getByRole("link", { name: /^E2E-DIGEST：库里膝盖超伸/ });
    await expect(first).toHaveAttribute("href", "#story-e2e_espn_curry");
    // The Chinese key points first, then the headlines, in Chinese where translated.
    const card = page.getByRole("region", { name: "今日要点" });
    const headline = card.locator("h3[lang=zh-CN]").filter({ hasText: "勇士斯蒂芬·库里将接受膝盖核磁共振检查" });
    await expect(headline).toBeVisible();
    expect((await digest.boundingBox())!.y).toBeLessThan((await card.locator("h3").first().boundingBox())!.y);
    await first.click();
    await expect(page.locator("#story-e2e_espn_curry")).toBeInViewport();

    await page.goto("/zh/news");
    await expect(page.getByRole("region", { name: "要点速览" }).getByRole("link").first()).toHaveAttribute(
      "href",
      "#story-e2e_espn_curry",
    );

    await page.goto("/en");
    const en = page.getByRole("region", { name: "Top stories" }).getByRole("region", { name: "Digest" });
    await expect(en).toContainText("AI digest");
    await expect(en.getByRole("link").first()).toHaveText(/^E2E-DIGEST: Curry hyperextended his knee/);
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
