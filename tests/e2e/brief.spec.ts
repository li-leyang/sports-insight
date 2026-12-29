import { expect, type Page, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { isLocalSupabase } from "./auth";

/**
 * Today's brief, from rows written the way the ingest writes them (through the token-checked functions), so no
 * test reads a real feed. The page only ever reads stored rows; the refresh it starts on open is stubbed here.
 */

// The writer seeded by supabase/seed.sql, on the local Supabase only.
const TOKEN = process.env.E2E_BRIEF_WRITE_TOKEN ?? "local-brief-token";
const HOUR = 3_600_000;

async function seedBrief() {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  const now = Date.now();
  const ago = (hours: number) => new Date(now - hours * HOUR).toISOString();
  const call = async (fn: string, args: Record<string, unknown>) => {
    const { data, error } = await db.rpc(fn, { token: TOKEN, ...args });
    if (error) throw new Error(`${fn}: ${JSON.stringify(error)}`);
    return data;
  };
  const changeAt = ago(0.5);
  const item = (over: Record<string, unknown>) => ({
    kind: "news",
    summary: null,
    byline: null,
    reporter: null,
    paywalled: false,
    game_id: null,
    body: null,
    ...over,
  });
  await call("add_news_items", {
    items: [
      item({
        id: "e2e:athletic:derozan",
        source: "athletic",
        topic: "release",
        title: "DeMar DeRozan, Nuggets agree to part ways after less than half a season together: Sources",
        url: "https://www.nytimes.com/athletic/7894516/2026/12/28/demar-derozan-released-denver-nuggets-nba/",
        published_at: ago(3),
        reporter: "Shams Charania",
        paywalled: true,
        players: ["3978"],
        teams: ["7"],
      }),
      item({
        id: "e2e:hr:derozan",
        source: "hoopsrumors",
        topic: "release",
        title: "Nuggets Waive DeMar DeRozan",
        url: "https://www.hoopsrumors.com/2026/12/nuggets-waive-demar-derozan.html",
        published_at: ago(2.5),
        players: ["3978"],
        teams: ["7"],
      }),
      item({
        id: "txn:e2e:derozan",
        source: "espn-transactions",
        kind: "transaction",
        topic: "release",
        title: "Waived G DeMar DeRozan.",
        url: "https://www.espn.com/nba/transactions",
        published_at: ago(2),
        players: ["3978"],
        teams: ["7"],
        body: JSON.stringify([{ date: ago(2).slice(0, 10), teamId: "7", note: "Waived G DeMar DeRozan." }]),
      }),
      item({
        id: "e2e:hr:kuminga",
        source: "hoopsrumors",
        topic: "trade",
        title: "Warriors, Hawks Discussing Jonathan Kuminga Trade",
        url: "https://www.hoopsrumors.com/2026/12/warriors-hawks-discussing-jonathan-kuminga-trade.html",
        published_at: ago(1),
        reporter: "Marc Stein",
        players: ["4433247"],
        teams: ["9", "1"],
      }),
      item({
        id: "e2e:espn:curry",
        source: "espn",
        topic: "injury",
        title: "Warriors' Stephen Curry to have MRI on hyperextended knee",
        url: "https://www.espn.com/nba/story/_/id/50905088/warriors-stephen-curry-mri",
        published_at: ago(0.7),
        players: ["3975"],
        teams: ["9"],
      }),
      item({
        id: `injury:3975:${changeAt}`,
        source: "espn-injuries",
        kind: "injury",
        topic: "injury",
        title: "Stephen Curry (Knee): Not listed -> Day-To-Day",
        url: "https://www.espn.com/nba/player/_/id/3975",
        published_at: changeAt,
        players: ["3975"],
        teams: ["9"],
      }),
    ],
  });
  const story = (over: Record<string, unknown>) => ({
    status: "official",
    game_id: null,
    first_reporter: null,
    heat: {},
    ...over,
  });
  await call("replace_stories", {
    since: ago(72),
    stories: [
      story({
        id: "e2e:athletic:derozan",
        topic: "release",
        headline_id: "e2e:athletic:derozan",
        players: ["3978"],
        teams: ["7"],
        first_at: ago(3),
        last_at: ago(2),
        first_reporter: "Shams Charania",
        outlets: 3,
        score: 30,
        items: ["e2e:athletic:derozan", "e2e:hr:derozan", "txn:e2e:derozan"],
      }),
      story({
        id: "e2e:hr:kuminga",
        topic: "trade",
        status: "report",
        headline_id: "e2e:hr:kuminga",
        players: ["4433247"],
        teams: ["9", "1"],
        first_at: ago(1),
        last_at: ago(1),
        first_reporter: "Marc Stein",
        outlets: 1,
        score: 25,
        items: ["e2e:hr:kuminga"],
      }),
      story({
        id: "e2e:espn:curry",
        topic: "injury",
        headline_id: "e2e:espn:curry",
        players: ["3975"],
        teams: ["9"],
        first_at: ago(0.7),
        last_at: changeAt,
        outlets: 2,
        score: 28,
        items: ["e2e:espn:curry", `injury:3975:${changeAt}`],
      }),
    ],
  });
  await call("save_injuries", {
    snapshot: [
      { player_id: "3975", team_id: "9", name: "Stephen Curry", status: "Day-To-Day", injury: "Knee" },
      { player_id: "4433247", team_id: "9", name: "Jonathan Kuminga", status: "Out", injury: "Shoulder" },
    ],
    changes: [
      {
        player_id: "3975",
        team_id: "9",
        name: "Stephen Curry",
        from_status: null,
        to_status: "Day-To-Day",
        injury: "Knee",
        changed_at: changeAt,
      },
    ],
  });
  const line = (pts: number, won: boolean) => ({
    pts,
    reb: 6,
    ast: 9,
    stl: 1,
    blk: 0,
    fgm: 15,
    fga: 26,
    tpm: 5,
    tpa: 11,
    ftm: 10,
    fta: 12,
    tov: 3,
    min: 37,
    score: won ? [121, 115] : [115, 121],
    won,
  });
  await call("save_performances", {
    perfs: [
      {
        game_id: "401999001",
        player_id: "3945274",
        team_id: "13",
        opponent_id: "2",
        played_at: ago(20),
        line: line(45, true),
        game_score: 34.1,
        flags: ["40pts"],
      },
      {
        game_id: "401999001",
        player_id: "4065648",
        team_id: "2",
        opponent_id: "13",
        played_at: ago(20),
        line: line(31, false),
        game_score: 22.4,
        flags: [],
      },
    ],
  });
  await call("add_media_episodes", {
    episodes: [
      {
        id: "e2e:zach-lowe:1",
        source: "zach-lowe",
        kind: "podcast",
        title: "E2E: Knicks Extend KAT, and the Unsung Heroes of the Season",
        url: "https://example.com/e2e/zach-lowe-1.mp3",
        published_at: ago(5),
        duration_seconds: 5354,
        players: [],
        teams: ["18"],
      },
    ],
  });
  await seedTakes(call, ago);
  await call("set_brief_state", {
    key: "x-trends",
    value: {
      fetchedAt: ago(0.1),
      items: [{ title: "Steph", url: "https://x.com/search?q=Steph", rank: 3, players: ["3975"], teams: ["9"] }],
    },
  });
  // Just brought up to date, so opening Today doesn't refresh it (tests that want that move the clock).
  await call("claim_brief_run", { job: "news", min_gap_seconds: 0, stale_seconds: 0 });
  await call("finish_brief_run", { job: "news", ok: true, detail: {} });
}

/**
 * Two digested episodes, as the takes job writes them (scripts/digest-takes.mts): First Take with Stephen A. Smith
 * and a guest the audio didn't name, and The Hoop Collective with Brian Windhorst. From real digests, shortened.
 */
async function seedTakes(
  call: (fn: string, args: Record<string, unknown>) => Promise<unknown>,
  ago: (hours: number) => string,
) {
  await call("add_media_episodes", {
    episodes: [
      {
        id: "e2e:first-take:1",
        source: "first-take",
        kind: "podcast",
        title: "E2E: What have you seen from LeBron with the 76ers so far?",
        url: "https://example.com/e2e/first-take-1.mp3",
        published_at: ago(6),
        duration_seconds: 2800,
        players: ["1966"],
        teams: ["20"],
      },
      {
        id: "e2e:hoop-collective:1",
        source: "hoop-collective",
        kind: "podcast",
        title: "E2E: KAT Extension Huge For Knicks",
        url: "https://example.com/e2e/hoop-collective-1.mp3?updated=1",
        published_at: ago(9),
        duration_seconds: 3899,
        players: ["3136195"],
        teams: ["18"],
      },
    ],
  });
  const take = (over: Record<string, unknown>) => ({
    players: [],
    teams: [],
    names: [],
    strong: false,
    check: "quote",
    ...over,
  });
  await call("save_episode_takes", {
    episode_id: "e2e:first-take:1",
    model: "gemini-helium",
    players: ["1966", "3059318"],
    teams: ["20"],
    takes: [
      take({
        speaker: "Stephen A. Smith",
        players: ["1966"],
        teams: ["20"],
        names: ["LeBron James", "Philadelphia 76ers"],
        zh: "Stephen A. Smith 称 LeBron James 为“长青史上最佳”，指出从未有人在如此漫长的职业生涯中保持如此巅峰状态。",
        en: "Stephen A. Smith calls LeBron James the GOAT of longevity: no one has been this great for this long.",
        quote: "There is no one who has been this great for this long.",
        at: 1115,
      }),
      take({
        speaker: "Stephen A. Smith",
        players: ["3059318"],
        teams: ["20"],
        names: ["Joel Embiid", "Philadelphia 76ers"],
        zh: "Stephen A. Smith 担心 76ers 的阵容深度，但预测只要 Joel Embiid 恢复七成状态，76ers 就能夺冠。",
        en: "Stephen A. Smith worries about the 76ers' depth but predicts a title if Joel Embiid gets back to 70 percent.",
        at: 1185,
        strong: true,
        check: "subject",
      }),
      take({
        zh: "嘉宾认为 76ers 拥有联盟最佳首发五人组。",
        en: "A guest says the 76ers have the best starting five in the league.",
        teams: ["20"],
        names: ["Philadelphia 76ers"],
        at: 1076,
      }),
    ],
  });
  await call("save_episode_takes", {
    episode_id: "e2e:hoop-collective:1",
    model: "gemini-helium",
    players: ["3136195"],
    teams: ["18"],
    takes: [
      take({
        speaker: "Brian Windhorst",
        players: ["3136195"],
        teams: ["18"],
        names: ["Karl-Anthony Towns", "New York Knicks"],
        zh: "Brian Windhorst 认为 Knicks 必须接受 Karl-Anthony Towns 的续约，因为 Towns 的身价只升不降。",
        en: "Brian Windhorst argues the Knicks had to accept Karl-Anthony Towns' extension because his value only rose.",
        quote: "With all due respect, the Knicks had to accept this deal.",
        at: 218,
      }),
    ],
  });
  await call("claim_brief_run", { job: "takes", min_gap_seconds: 0, stale_seconds: 0 });
  await call("finish_brief_run", { job: "takes", ok: true, detail: {} });
}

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

  test("top stories: one headline per story with every outlet, reports marked 传闻 until official", async ({
    page,
  }) => {
    await stubRefresh(page);
    await page.goto("/zh");
    const top = page.getByRole("region", { name: "今日要点" });
    const stories = top.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3 }) });
    // Ranked: the fresh injury, the official release, then the reported trade.
    // Headlines stay in their English.
    await expect(stories.locator("h3[lang=en]")).toHaveText([
      "Warriors' Stephen Curry to have MRI on hyperextended knee",
      "DeMar DeRozan, Nuggets agree to part ways after less than half a season together: Sources",
      "Warriors, Hawks Discussing Jonathan Kuminga Trade",
    ]);

    const release = stories.nth(1);
    await expect(release.getByText("官方", { exact: true })).toBeVisible();
    await expect(release.getByText("传闻", { exact: true })).toHaveCount(0);
    // ESPN's notes in Chinese, with the Chinese name; every other outlet beside it; who broke it.
    await expect(release).toContainText("裁掉后卫");
    await expect(release.getByRole("link", { name: "德玛尔·德罗赞" }).first()).toBeVisible();
    await expect(release.getByRole("link", { name: "Hoops Rumors" })).toBeVisible();
    await expect(release).toContainText("Shams Charania");
    await expect(release.locator("h3 a")).toHaveAttribute("href", /nytimes\.com\/athletic\//);

    const trade = stories.nth(2);
    await expect(trade.getByText("传闻", { exact: true })).toBeVisible();
    await expect(trade).toContainText("Marc Stein");

    // The injury's line from ESPN's list, in Chinese.
    await expect(stories.nth(0)).toContainText("斯蒂芬·库里");

    // In English, the same tags.
    await page.goto("/en");
    const en = page.getByRole("region", { name: "Top stories" });
    await expect(en.getByText("Report", { exact: true })).toBeVisible();
    await expect(en.getByText("Official", { exact: true })).toBeVisible();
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
    // Marked as AI-generated, with the model; when the job last ran.
    await expect(section).toContainText("Gemini Helium 根据节目音频生成的 AI 摘要");
    await expect(section.getByText(/更新/).filter({ visible: true })).toBeVisible();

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
      // Greeting, my day, then the top stories (above the scoreboard, games not on).
      const myDay = await page.getByRole("region", { name: "My day" }).boundingBox();
      expect(myDay!.y).toBeLessThan(t!.y);
      expect(t!.y).toBeLessThan(b!.y);
    } else {
      // The rail on the right, level with the top stories.
      expect(b!.x).toBeGreaterThan(t!.x + t!.width - 1);
      expect(Math.abs(b!.y - t!.y)).toBeLessThan(2);
    }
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
