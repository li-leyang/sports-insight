import { type BrowserContext, devices, expect, type Page, test } from "@playwright/test";
import { adminClient, E2E_EMAIL } from "./auth";
import { test as ownTest } from "./own-account";

/** The league's time zone: its day (ESPN's scoreboard date) runs from midnight Eastern to after the last game. */
const LEAGUE_ZONE = "America/New_York";

/**
 * Reads the site as a reader in New York, whose "today" is the league's: on a day with games, one is still to
 * come or on from midnight until the last ends. A reader in UTC (CI's runners) or Asia has finished games only
 * for most of the day, so tests that need a game not over yet would skip most runs. Pair with
 * `test.use({ timezoneId: LEAGUE_ZONE })`, so the device agrees with the saved zone.
 */
async function leagueDay(context: BrowserContext, baseURL: string) {
  await context.addCookies([{ name: "si-tz", value: LEAGUE_ZONE, url: baseURL }]);
}

test.describe("signed-in app", () => {
  test("opens in English by default and remembers 中文", async ({ page, context }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/en$/);
    await expect(page.getByRole("radio", { name: "EN" })).toHaveAttribute("aria-checked", "true");

    await page.getByRole("radio", { name: "中文" }).click();
    await expect(page).toHaveURL(/\/zh$/);
    await expect(page.getByRole("link", { name: "今日速览" }).filter({ visible: true }).first()).toBeVisible();
    expect((await context.cookies()).find((c) => c.name === "si-locale")?.value).toBe("zh");

    await page.goto("/explore");
    await expect(page).toHaveURL(/\/zh\/explore$/);
  });

  test("the sidebar's brand carries the tagline on one line", async ({ page, isMobile }) => {
    test.skip(isMobile, "the phone header has no tagline");
    for (const [locale, tagline] of [
      ["en", "All-in-one platform for NBA reporters"],
      ["zh", "NBA 记者一站式平台"],
    ]) {
      await page.goto(`/${locale}`);
      const line = page.getByRole("complementary").getByText(tagline, { exact: true });
      await expect(line).toBeVisible();
      // One line of 12px text: no wrap onto a second.
      expect((await line.boundingBox())!.height).toBeLessThan(20);
    }
  });

  test("finds a player by English and Chinese name and shows the contract", async ({ page }) => {
    await page.goto("/en/explore");
    const search = page.getByRole("searchbox");
    await search.fill("doncic");
    await page.getByRole("link", { name: /Luka Doncic/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Luka Doncic" })).toBeVisible();
    await expect(page.getByText("卢卡·东契奇").filter({ visible: true })).toBeVisible();
    await expect(page.getByText("Salary this season").filter({ visible: true })).toBeVisible();
    // The season tile (the career highs below have a "Points" tile too).
    await expect(page.getByText("Points", { exact: true }).filter({ visible: true }).first()).toBeVisible();

    await page.goto("/zh/explore");
    await page.getByRole("searchbox").fill("勇士");
    await page.getByRole("link", { name: /金州勇士/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "金州勇士" })).toBeVisible();
    // The roster card by its heading (commentators' takes on the page can mention a 阵容 too).
    await expect(page.getByRole("heading", { name: /^阵容/ }).filter({ visible: true })).toBeVisible();
  });

  test("finds players and teams by what fans call them, and shows those nicknames", async ({ page }) => {
    await page.goto("/zh/explore");
    await page.getByRole("searchbox").fill("字母哥");
    await page.getByRole("link", { name: /扬尼斯·阿德托昆博/ }).click();
    // The player's page is read from ESPN on the server first, which can take a while when it is slow.
    await expect(page.getByRole("heading", { level: 1, name: "扬尼斯·阿德托昆博" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/^外号\s*字母哥$/)).toBeVisible();

    // Former players too, and in English the US fans' nicknames.
    await page.goto("/en/explore");
    await page.getByRole("searchbox").fill("black mamba");
    await page
      .getByRole("link", { name: /Kobe Bryant/ })
      .first()
      .click();
    await expect(page.getByText(/^Nicknames\s*Black Mamba$/)).toBeVisible();

    await page.goto("/zh/teams/2");
    await expect(page.getByText(/^外号\s*绿军、我凯$/)).toBeVisible();
    await expect(page.getByText(/^港台译名\s*塞尔提克$/)).toBeVisible();
    // A team without a nickname in the language has no line.
    await page.goto("/zh/teams/20");
    await expect(page.getByRole("heading", { level: 1, name: "费城76人" })).toBeVisible();
    await expect(page.getByText(/^外号/)).toHaveCount(0);
    // Hong Kong and Taiwan names find the team too.
    await page.goto("/zh/explore");
    await page.getByRole("searchbox").fill("溜马");
    await expect(page.getByRole("link", { name: /印第安纳步行者/ })).toBeVisible();
  });

  test("finds former players, most famous first, and shows their careers", async ({ page }) => {
    await page.goto("/en/explore");
    const search = page.getByRole("searchbox");
    await search.fill("jordan");
    // Michael Jordan outranks every current Jordan once the former players arrive from the server.
    const first = page.locator(`[id="${await search.getAttribute("aria-controls")}"] li`).first();
    await expect(first).toContainText("Michael Jordan");
    await expect(first).toContainText("Former player");
    await first.getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1, name: "Michael Jordan" })).toBeVisible();
    await expect(
      page
        .getByText(/^Former player · 1984-2003$/)
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
    await expect(page.getByText("Total 32,292").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText("Salary this season")).toHaveCount(0);
    await expect(page.getByText("1992-93").filter({ visible: true }).first()).toBeVisible();

    // Before ESPN's stats begin, the career and draft come from Wikipedia.
    await page.goto("/zh/explore");
    await page.getByRole("searchbox").fill("拉里·伯德");
    await page
      .getByRole("link", { name: /拉里·伯德/ })
      .first()
      .click();
    await expect(page.getByRole("heading", { level: 1, name: "拉里·伯德" })).toBeVisible();
    await expect(page.getByText("合计 21,791").filter({ visible: true }).first()).toBeVisible();
    await expect(
      page.getByText("1978年第1轮第6顺位被波士顿凯尔特人选中").filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      page
        .getByText(/生涯数据来自维基百科/)
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
  });

  test("player page has shooting, this season's games, splits and every season", async ({ page }) => {
    await page.goto("/en/players/1966");
    await expect(page.getByRole("heading", { level: 1, name: "LeBron James" })).toBeVisible();
    await expect(page.getByText("3-pointers", { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "This season's games" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Home and road" })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: "Home" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Season by season" })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: /2003-04/ })).toBeHidden();
    await page.getByText(/Show all \d+ seasons/).click();
    await expect(page.getByRole("rowheader", { name: /2003-04/ })).toBeVisible();
  });

  test("player page has his teams, how he joined each, and his career with highs", async ({ page }) => {
    await page.goto("/en/players/1966");
    // When and how he joined his team now, in the bio.
    const bio = page.locator(".glass").filter({ has: page.getByRole("heading", { name: "Bio" }) });
    await expect(bio.getByText("Joined", { exact: true })).toBeVisible();
    // Every team, newest first, with how he arrived and left (ESPN's notes since 2001).
    const teams = page.locator(".glass").filter({ has: page.getByRole("heading", { name: "Teams", exact: true }) });
    await expect(teams.getByText("Now", { exact: true })).toBeVisible();
    await expect(teams.getByText(/^Drafted, round 1, pick 1, 2003$/)).toBeVisible();
    await expect(teams.getByText(/^Sign-and-trade from the Cavaliers, Jul 2010$/)).toBeVisible();
    await expect(teams.getByText(/^Traded to the Heat, Jul 2010$/)).toBeVisible();
    // Two stints with Cleveland, each its own row.
    await expect(teams.getByRole("link", { name: "Cavaliers", exact: true })).toHaveCount(2);
    // Career lines, regular season and playoffs, team by team, and his best games.
    const career = page
      .locator(".glass")
      .filter({ has: page.getByRole("heading", { name: "Career stats", exact: true }) });
    await expect(career.getByRole("rowheader", { name: "Playoffs" }).first()).toBeVisible();
    await expect(career.getByRole("heading", { name: "By team, regular season" })).toBeVisible();
    await expect(career.getByRole("heading", { name: "Career highs" })).toBeVisible();
    const points = career.getByRole("link", { name: /^Points/ }).first();
    await expect(points).toHaveAttribute("href", /^\/en\/games\/\d+$/);
    await expect(points).toContainText(/Points\s*\d{2}/);

    // A draft-night trade the notes don't record, worked out from where he first played.
    await page.goto("/zh/players/3945274");
    const path = page.locator(".glass").filter({ has: page.getByRole("heading", { name: "过往球队" }) });
    await expect(path.getByText("选秀权交易加盟（来自老鹰）")).toBeVisible();
    await expect(path.getByText(/^2025年2月 交易加盟（来自独行侠）$/)).toBeVisible();
    await expect(page.getByText(/^2025年2月 交易加盟（来自独行侠）$/)).toHaveCount(2);
  });

  test("player page shows the six-axis profile and the role", async ({ page }, testInfo) => {
    await page.goto("/en/players/3112335");
    const card = page.locator(".glass").filter({ has: page.getByRole("heading", { name: "Player profile" }) });
    // Built from the season's box scores, which a fresh database loads in the background.
    await expect(async () => {
      await page.reload();
      await expect(card).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 90_000 });
    await expect(card.getByRole("img", { name: /^Nikola Joki.'s six percentiles this season$/ })).toBeVisible();
    const corners = card.getByRole("button", { name: /: \d+th percentile, / });
    await expect(corners).toHaveCount(6);
    // The role, labeled by hand.
    await expect(card.getByText("Playmaking hub", { exact: true })).toBeVisible();
    await expect(card.getByText(/^The offense runs through the ball at the top/)).toBeVisible();
    // Against the same position first, the whole league a tap away.
    await expect(card.getByRole("button", { name: "Same position", pressed: true })).toBeVisible();
    await expect(card.getByText("Position median", { exact: true })).toBeVisible();
    await expect(card.getByText(/rotation centers; 50 is the median at the position/)).toBeVisible();
    await card.getByRole("button", { name: "Whole league" }).click();
    await expect(card.getByText("League median", { exact: true })).toBeVisible();
    await expect(corners).toHaveCount(6);
    await expect(card.getByText(/^(Superstar|All-Star level|Quality starter)$/)).toBeVisible();
    await expect(card.getByText(/^Overall No\. \d+ of \d+ · No\. \d+ of \d+ centers$/)).toBeVisible();
    // The numbers behind a corner, on hover with a mouse.
    if (testInfo.project.name === "desktop") {
      await corners.first().locator("circle").first().hover();
      await expect(page.getByRole("tooltip")).toContainText(/Scoring · \d+th percentile.*points per 36 minutes/);
    }
  });

  test("player stats switch between the season, the last few games and the playoffs", async ({ page }) => {
    // Each switch loads the stats from ESPN on the server first, which can take a while when it is slow.
    const NAVIGATION_TIMEOUT = 15_000;
    await page.goto("/en/players/3112335");
    // The country he plays for, with its flag.
    await expect(page.getByTitle("Country").filter({ hasText: "Serbia" })).toContainText("🇷🇸");
    const stats = page.getByRole("navigation", { name: "Games" });
    await stats.getByRole("link", { name: "Last 5" }).click();
    await expect(page).toHaveURL(/last=5/, { timeout: NAVIGATION_TIMEOUT });
    await expect(page.getByRole("heading", { name: /Regular season · Last 5$/ })).toBeVisible();
    // The box scores behind advanced stats load in the background on a fresh database; reload until they're in.
    await expect(async () => {
      await page.reload();
      await expect(page.getByRole("region", { name: "Advanced" })).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 90_000 });
    await expect(page.getByRole("region", { name: "Advanced" }).getByText("TS%")).toBeVisible();
    await expect(
      page.locator("[data-freshness]").filter({ hasText: /^Checked [^·]* · ESPN box scores\./ }),
    ).toBeVisible();

    await page
      .getByRole("navigation", { name: "Part of the season" })
      .getByRole("link", { name: /playoffs/i })
      .click();
    await expect(page).toHaveURL(/part=playoffs/, { timeout: NAVIGATION_TIMEOUT });
    await expect(page.getByRole("heading", { name: /Playoffs · Last 5$/ })).toBeVisible();
  });

  test("team page shows ranks, playoff history and Chinese names for the whole roster", async ({ page }) => {
    await page.goto("/en/teams/2");
    await expect(page.getByText(/in the East$/).filter({ visible: true })).toBeVisible();
    await expect(page.getByText(/in the Atlantic Division$/).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Playoff history" })).toBeVisible();
    const titles = page.getByText("NBA titles", { exact: true }).filter({ visible: true });
    await expect(titles.locator("xpath=..")).toContainText("18");

    await page.goto("/zh/teams/2");
    await expect(page.getByText(/^东部第\d+$/).filter({ visible: true })).toBeVisible();
    // Every roster link shows a Chinese name, including bench players.
    const roster = page.getByRole("region", { name: "阵容" }).locator('a[href^="/zh/players/"]');
    await expect(roster.first()).toBeVisible();
    for (const name of await roster.allInnerTexts()) expect(name).toMatch(/[一-鿿]/);
  });

  test("Chinese pages use Chinese draft lines, metric units, 亿 and arena names", async ({ page }) => {
    await page.goto("/zh/players/3975");
    const bio = page.locator("dl").filter({ hasText: "选秀" }).first();
    await expect(bio).toContainText("2009年第1轮第7顺位被勇士选中");
    await expect(bio).toContainText(/1\.\d{2} m/);
    await expect(bio).toContainText(/\d+ kg/);

    await page.goto("/zh/players/2991230");
    await expect(page.locator("dl").filter({ hasText: "选秀" }).first()).toContainText("落选秀");

    await page.goto("/zh/teams/9");
    await expect(page.getByText("大通中心 · 旧金山")).toBeVisible();
    // A payroll over 100 million dollars reads in 亿, not tens of thousands of 万.
    await expect(page.getByText(/^\d+(\.\d+)?亿美元$/).first()).toBeVisible();
  });

  test("team page shows the coaching staff, in Chinese with the English names", async ({ page }) => {
    await page.goto("/zh/teams/9");
    const staff = page
      .getByRole("heading", { name: "教练组" })
      .locator("xpath=ancestor::div[contains(@class,'glass')][1]");
    await expect(staff.getByText("主教练", { exact: true })).toBeVisible();
    await expect(staff.getByText("史蒂夫·科尔")).toBeVisible();
    await expect(staff.getByText("Steve Kerr")).toBeVisible();
    await expect(staff.getByText(/执教 NBA 第 \d+ 个赛季/)).toBeVisible();
    await expect(staff.getByText(/助理教练 · \d+/)).toBeVisible();
    await expect(staff.getByText("副主教练")).toBeVisible();
  });

  test("team page shows the owners under the arena, with stakes, in both languages", async ({ page }) => {
    await page.goto("/zh/teams/13");
    const hero = page.locator("section[data-theme=dark]").first();
    await expect(hero.getByText("马克·沃尔特")).toBeVisible();
    await expect(hero.getByText("(控股)")).toBeVisible();
    await expect(hero.getByText("珍妮·巴斯")).toBeVisible();
    // Small minority partners are counted, not listed.
    await expect(hero.getByText("另有4位小股东")).toBeVisible();
    await expect(hero.getByText("托德·伯利")).toHaveCount(0);
    await expect(hero.getByText("出售中")).toBeVisible();
    // The owners come right after the arena line (the one with the map pin).
    const owners = hero.locator("p").filter({ hasText: "马克·沃尔特" });
    await expect(owners.locator("xpath=preceding-sibling::p[1]").locator("svg.lucide-map-pin")).toBeVisible();

    await page.goto("/en/teams/6");
    const mavs = page.locator("section[data-theme=dark]").first();
    await expect(mavs.getByText("Patrick Dumont")).toBeVisible();
    await expect(mavs.getByText("(69%)")).toBeVisible();
  });

  test("team and player pages link to official social accounts, and to Weibo and Douyin search when there is none", async ({
    page,
  }) => {
    await page.goto("/en/teams/13");
    await expect(page.getByRole("link", { name: /Official Instagram: @lakers/ })).toHaveAttribute(
      "href",
      "https://www.instagram.com/lakers/",
    );
    await expect(page.getByRole("link", { name: /Official X \(Twitter\): @Lakers/ })).toHaveAttribute(
      "href",
      "https://x.com/Lakers",
    );
    // The Lakers' Weibo is linked from their NBA.com page; Douyin has no known account, so it searches.
    await expect(page.getByRole("link", { name: /Official Weibo/ })).toHaveAttribute(
      "href",
      "https://weibo.com/la_lakers",
    );
    await expect(page.getByRole("link", { name: "Search Weibo" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Search Douyin" })).toHaveAttribute(
      "href",
      `https://www.douyin.com/search/${encodeURIComponent("洛杉矶湖人")}?type=user`,
    );

    await page.goto("/zh/players/3975");
    await expect(page.getByRole("link", { name: /官方 Instagram: @stephencurry30/ })).toHaveAttribute(
      "href",
      "https://www.instagram.com/stephencurry30/",
    );
    await expect(page.getByRole("link", { name: /官方 X（推特）: @StephenCurry30/ })).toHaveAttribute(
      "href",
      "https://x.com/StephenCurry30",
    );
    // No Weibo account on record for Curry: a search by his Chinese name instead.
    await expect(page.getByRole("link", { name: "在微博搜索" })).toHaveAttribute(
      "href",
      `https://s.weibo.com/user?q=${encodeURIComponent("斯蒂芬·库里")}`,
    );
    await expect(page.getByRole("link", { name: "在抖音搜索" })).toBeVisible();
  });

  test("team page lists schedule, results and roster salaries", async ({ page }) => {
    await page.goto("/en/teams/13");
    await expect(page.getByRole("heading", { level: 1, name: "Los Angeles Lakers" })).toBeVisible();
    await expect(page.getByText("Upcoming games").filter({ visible: true })).toBeVisible();
    await expect(page.getByText("Recent results").filter({ visible: true })).toBeVisible();
    // The last 10 games' record, e.g. "Last 10: 7-3".
    await expect(page.getByText(/^Last 10: \d+-\d+$/)).toBeVisible();
    await expect(page.getByText("Payroll", { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByText("Payroll by season")).toBeVisible();
    // The roster by position, forwards, centers, then guards, each starting with its starters. (Luka may also be
    // tagged in a commentator's take on the page, so he is looked for in the roster.)
    const roster = page.getByRole("region", { name: "Roster" });
    await expect(roster.getByRole("link", { name: /Luka Doncic/ })).toBeVisible();
    const groups = roster.getByRole("columnheader").filter({ hasText: /^(Forwards|Centers|Guards|Others) · \d+$/ });
    await expect(groups.first()).toBeVisible();
    const order = (await groups.allInnerTexts()).map((g) => g.split(" ·")[0]);
    expect(order).toEqual(["Forwards", "Centers", "Guards", "Others"].filter((g) => order.includes(g)));
    for (const header of ["Age", "Country", "GP", "GS", "MIN", "PTS", "REB", "AST", "FG%", "3P%", "FT%", "Salary"])
      await expect(roster.getByRole("columnheader", { name: header, exact: true })).toBeVisible();
    // Luka's row: age with birth date, country, and his numbers.
    const luka = roster.getByRole("row").filter({ hasText: "Luka Doncic" });
    await expect(luka).toContainText("2/28/1999");
    await expect(luka).toContainText("Slovenia");
    // His season numbers, from the box scores (one decimal), not dashes.
    await expect(luka).toContainText(/\d\.\d/);
    // Starters (the latest game's five) come first in their groups: no starter after a non-starter.
    const rows = await roster
      .locator("tbody tr")
      .evaluateAll((trs) =>
        trs.map((tr) =>
          tr.querySelector("th[scope=colgroup]") ? "group" : tr.textContent!.includes("Starter") ? "S" : "-",
        ),
      );
    expect(
      rows
        .join("")
        .split("group")
        .every((g) => !/-S/.test(g)),
    ).toBe(true);
    expect(rows.filter((r) => r === "S").length).toBe(5);
  });

  test("standings and all 30 teams are on Players & Teams", async ({ page }) => {
    await page.goto("/en/explore");
    // Role queries ignore the hidden copies React uses while streaming in content.
    await expect(page.getByRole("heading", { name: "East", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "West", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "All teams" })).toBeVisible();
    // 30 teams in the standings plus 30 in the grid.
    await expect(
      page
        .getByRole("link")
        .filter({ has: page.getByRole("img") })
        .and(page.locator('[href^="/en/teams/"]')),
    ).toHaveCount(60);
  });

  test("the top bar shows the deployed version beside the logo, in both languages", async ({ page }) => {
    const server = (await (await page.request.get("/api/version")).json()) as { version: string };
    for (const locale of ["en", "zh"]) {
      await page.goto(`/${locale}`);
      const logo = page.getByRole("link", { name: "NBA Journalist Insight" }).filter({ visible: true });
      const label = logo.getByTestId("app-version");
      await expect(label).toHaveText(`v${server.version}`);
      // On the logo's row, within the screen.
      const [logoBox, labelBox] = [await logo.boundingBox(), await label.boundingBox()];
      expect(labelBox!.y).toBeGreaterThanOrEqual(logoBox!.y);
      expect(labelBox!.y + labelBox!.height).toBeLessThanOrEqual(logoBox!.y + logoBox!.height);
      expect(labelBox!.x + labelBox!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    }
  });

  test("unknown pages show a friendly not-found screen", async ({ page }) => {
    await page.goto("/zh/does-not-exist");
    await expect(page.getByText("找不到这个页面").filter({ visible: true })).toBeVisible();
    await page.getByRole("link", { name: "回到今日速览" }).click();
    await expect(page).toHaveURL(/\/zh$/);
  });
});

test.describe("freshness", () => {
  /** The page's visible freshness stamps' texts. */
  const stamps = (page: Page) => page.locator("[data-freshness]").filter({ visible: true });

  test("every data card says when its numbers were fetched, and from where", async ({ page }) => {
    const pages: [string, RegExp[]][] = [
      [
        "/en/records",
        [/^Updated [^·]* · ESPN\./, /^Checked [^·]* · Wikipedia\./, /^Checked [^·]* · ESPN box scores\./],
      ],
      ["/en/records?view=teams", [/^Checked [^·]* · Wikipedia\./]],
      ["/en/players/1966", [/^Updated [^·]* · ESPN\./, /^Checked [^·]* · ESPN · Wikipedia\./]],
      [
        "/en/teams/9",
        [/^Updated [^·]* · ESPN\./, /^Checked [^·]* · Wikipedia\./, /^Checked [^·]* · ESPN · Wikipedia\./],
      ],
      ["/en/salaries", [/^Updated [^·]* · ESPN, by hand\./, /^Updated [^·]* · Basketball-Reference, by hand\./]],
      ["/en", [/^Updated [^·]* · ESPN\./]],
      ["/zh/records", [/^[^·]*更新 · ESPN\./, /^[^·]*核对 · 维基百科\./, /^[^·]*核对 · ESPN 技术统计\./]],
    ];
    for (const [path, expected] of pages) {
      await page.goto(path);
      for (const text of expected) await expect(stamps(page).filter({ hasText: text }).first()).toBeVisible();
    }
    // The exact time, with its zone, is in the tooltip and read out to screen readers.
    await page.goto("/en/records");
    const stamp = stamps(page).first();
    await expect(stamp).toHaveAttribute(
      "title",
      /^Fetched from ESPN on \w{3} \d{1,2}, \d{4}, \d{1,2}:\d{2} [AP]M \S+\.$/,
    );
    await expect(stamp.locator(".sr-only")).toHaveText(/Fetched from ESPN on .+\d{4}/);
    // It counts on while the page is open: "just now" or minutes, never the date of a fresh read.
    await expect(stamp.locator("time")).toHaveText(/^Updated (just now|\d+ (min|hr) ago)$/);
  });

  test("data older than its refresh schedule shows amber, not fresh", async ({ page }) => {
    await page.goto("/en/records");
    await expect(stamps(page).first()).toHaveAttribute("data-freshness", "ok");
    // Three days on, with the page still open: hourly ESPN totals and the daily Wikipedia check are both late.
    await page.clock.install({ time: Date.now() + 3 * 24 * 3_600_000 });
    await page.reload();
    for (const text of [/ · ESPN\./, / · Wikipedia\./])
      await expect(stamps(page).filter({ hasText: text }).first()).toHaveAttribute("data-freshness", "late");
    await expect(
      stamps(page)
        .filter({ hasText: / · Wikipedia\./ })
        .first(),
    ).toHaveAttribute("title", /Older than it should be/);
  });
});

test.describe("signed-in account", () => {
  test("the sign-in page sends you on to where you were going", async ({ page }) => {
    await page.goto("/en/login?next=%2Fen%2Fcalendar");
    await expect(page).toHaveURL(/\/en\/calendar$/);
    await page.goto("/en/login?next=https%3A%2F%2Fexample.com");
    await expect(page).toHaveURL(/\/en$/);
  });

  test("signing out returns to the sign-in page", async ({ page }) => {
    await page.goto("/en");
    await page.getByLabel(E2E_EMAIL).filter({ visible: true }).click();
    await page.getByRole("button", { name: "Sign out" }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/en\/login$/);
    await page.goto("/en/calendar");
    await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fcalendar$/);
  });
});

test.describe("rankings, honors and profile", () => {
  test("rankings tables filter by teams and numbers, and show the columns you pick", async ({ page }) => {
    // On a fresh database (CI's, or after a reset) the box score store starts empty: the first visit has the
    // games fetched and saved in the background, and a later visit counts them. Visit until it does.
    test.setTimeout(240_000);
    const table = page.getByRole("table");
    await expect(async () => {
      await page.goto("/en/rankings");
      await expect(page.getByRole("heading", { level: 1, name: "Rankings" })).toBeVisible();
      await expect(table.getByRole("row").nth(1)).toBeVisible({ timeout: 5_000 });
    }).toPass({ intervals: [5_000], timeout: 180_000 });
    await expect(
      page.locator("[data-freshness]").filter({ hasText: /^Checked [^·]* · ESPN box scores\./ }),
    ).toBeVisible();
    // The box score columns show at first, paint points included; advanced ones are opt-in.
    await expect(page.getByRole("columnheader", { name: "PITP" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "ORTG" })).toHaveCount(0);
    const columnsButton = page.getByRole("button", { name: /^Columns \(\d+\)$/ });
    const picker = page.getByRole("group", { name: "Columns" });
    // Each row reads "OPP PITP Opponents' points in the paint per game".
    const choice = (short: string) => picker.locator("label").filter({ hasText: new RegExp(`^${short}\\b`) });
    await columnsButton.click();
    await choice("ORTG").click();
    await choice("OPP PITP").click();
    await expect(choice("OPP PITP").getByRole("checkbox")).toBeChecked();
    await picker.getByRole("button", { name: "Done" }).click();
    await expect(page).toHaveURL(/cols=[^&]*ortg[^&]*oppPaintPts/);
    await expect(page.getByRole("columnheader", { name: "ORTG" })).toBeVisible();
    await page.getByRole("columnheader", { name: "OPP PITP" }).getByRole("button").click();
    // Fewest paint points allowed first.
    await expect(page.getByRole("columnheader", { name: "OPP PITP" })).toHaveAttribute("aria-sort", "ascending");
    await page.reload();
    await expect(page.getByRole("columnheader", { name: "OPP PITP" })).toHaveAttribute("aria-sort", "ascending");

    // None leaves just the sorted column; all shows every one, opponents' included.
    const headers = page.getByRole("table").getByRole("columnheader");
    await columnsButton.click();
    await picker.getByRole("button", { name: "Select none" }).click();
    await picker.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("button", { name: "Columns (0)" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "OPP PITP" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "PITP", exact: true })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("button", { name: "Columns (0)" })).toBeVisible();
    await columnsButton.click();
    await picker.getByRole("button", { name: "Select all" }).click();
    await picker.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("columnheader", { name: "OPP FTr" })).toBeVisible();
    expect(await headers.count()).toBeGreaterThan(40);

    await page.getByRole("link", { name: "Players", exact: true }).click();
    await expect(page).toHaveURL(/view=players/);
    await expect(page.getByText("MIN ≥ 15")).toBeVisible();
    // 20 rows a page; page 2 starts at rank 21, and a new page size starts again from page 1.
    const rows = page.getByRole("table").getByRole("rowheader");
    await expect(page.getByText(/^1-20 of \d+$/)).toBeVisible();
    await expect(rows).toHaveCount(20);
    await page.getByRole("navigation", { name: "Pages" }).getByRole("button", { name: "Page 2" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(rows.first()).toContainText(/^21/);
    await page.getByLabel("Per page").selectOption("50");
    await expect(page).toHaveURL(/size=50/);
    await expect(page).not.toHaveURL(/page=/);
    await expect(rows).toHaveCount(50);
    await page.reload();
    await expect(rows).toHaveCount(50);
    await page.getByLabel("Per page").selectOption("20");
    await page.getByRole("button", { name: /^Teams: / }).click();
    await page.getByRole("group", { name: "Teams" }).getByText("Lakers", { exact: true }).click();
    await page.getByRole("group", { name: "Teams" }).getByText("Celtics", { exact: true }).click();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("button", { name: "Teams: 2 teams" })).toBeVisible();
    await page.getByRole("button", { name: "Add filter" }).click();
    await page.getByLabel("Value").fill("10");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByText("PTS ≥ 10")).toBeVisible();
    await expect(page).toHaveURL(/teams=(13%2C2|2%2C13)/);
    await expect(page).toHaveURL(/f=min.gte.15%2Cpts.gte.10/);
    // Every row left is a Laker or a Celtic, and the view survives a reload.
    await page.reload();
    await expect(page.getByRole("button", { name: "Teams: 2 teams" })).toBeVisible();
    const players = page.getByRole("table").getByRole("rowheader");
    await expect(players.first()).toBeVisible();
    for (const href of await players
      .getByRole("link")
      .evaluateAll((links) => links.map((a) => a.getAttribute("href")))) {
      expect(href).toMatch(/^\/en\/players\/\d+$/);
    }
    for (const team of await players.locator("[data-team]").allTextContents()) expect(team).toMatch(/^(LAL|BOS)$/);

    await page.goto("/zh/rankings?view=players&last=5&part=playoffs");
    await expect(page.getByRole("link", { name: /季后赛$/, exact: false }).first()).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("link", { name: "近5场" })).toHaveAttribute("aria-current", "page");

    // Every game this season, with Chinese column names.
    await page.goto("/zh/rankings?view=teams&part=all");
    await expect(page.getByRole("link", { name: "全部比赛" })).toHaveAttribute("aria-current", "page");
    for (const name of ["内线得分", "快攻得分", "利用失误得分", "前场篮板", "后场篮板", "胜率"])
      await expect(page.getByRole("columnheader", { name, exact: true })).toBeVisible();
    await page.goto("/zh/rankings?view=teams&cols=ortg,tsPct");
    for (const name of ["进攻效率", "真实命中率"])
      await expect(page.getByRole("columnheader", { name, exact: true })).toBeVisible();
  });

  test("each column reads once: the sorted one right after the name on phones, in its place on desktops", async ({
    page,
  }, testInfo) => {
    const phone = testInfo.project.name === "phone";
    const headers = page.getByRole("table").getByRole("columnheader");
    for (const [view, sorted] of [
      ["teams", "胜率"],
      ["players", "得分"],
    ] as const) {
      await page.goto(`/zh/rankings?view=${view}`);
      await expect(page.getByRole("table").getByRole("row").nth(1)).toBeVisible({ timeout: 60_000 });
      const names = (await headers.allInnerTexts()).map((n) => n.trim());
      // Hidden copies aren't in the accessibility tree: what she sees, as a screen reader reads it.
      expect(new Set(names).size, names.join(" | ")).toBe(names.length);
      const sortedHeader = page.getByRole("columnheader", { name: sorted, exact: true });
      await expect(sortedHeader).toHaveCount(1);
      await expect(sortedHeader).toHaveAttribute("aria-sort", "descending");
      // On phones it sits next to the name, visible without scrolling; on desktops, in its column's place.
      const index = names.indexOf(sorted);
      if (phone) expect(index).toBe(1);
      else expect(index).toBeGreaterThan(1);
      await expect(sortedHeader).toBeInViewport();
      // Each row has as many cells shown as there are headers shown.
      const cells = await page
        .getByRole("table")
        .getByRole("row")
        .nth(1)
        .evaluate((row) => [...row.children].filter((c) => getComputedStyle(c).display !== "none").length);
      expect(cells).toBe(names.length);
      // Sorting the other way from the pinned header turns the same column around.
      await sortedHeader.getByRole("button").click();
      await expect(sortedHeader).toHaveAttribute("aria-sort", "ascending");
    }
  });

  test("all-time records show career leaders, this season's climbs and single-game records", async ({
    page,
  }, testInfo) => {
    await page.goto("/en/rankings");
    // Phones reach Records under More in the tab bar.
    if (testInfo.project.name === "phone") await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("link", { name: "Records" }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/en\/records$/);
    await expect(page.getByRole("link", { name: "Player records", exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("heading", { name: "All-time points leaders" })).toBeVisible();
    const board = page
      .getByRole("list", { name: "All-time points leaders" })
      .getByRole("listitem")
      .filter({ hasText: "LeBron James" });
    await expect(board).toContainText("Active");
    await expect(page.getByText(/^Moved up in \d{4}-\d{2}$/)).toBeVisible();
    // Each card filters by player, typed: an English name finds them on any page; Enter picks the first match.
    await expect(page.getByRole("combobox", { name: "Filter by player" })).toHaveCount(2);
    for (const title of [/^Moved up in /, /^Next up$/]) {
      // The innermost block with the card's heading and a filter: the card.
      const card = page
        .locator("div")
        .filter({ has: page.getByRole("heading", { name: title }) })
        .filter({ has: page.getByRole("combobox") })
        .last();
      const filter = card.getByRole("combobox", { name: "Filter by player" });
      await filter.click();
      const name = await card.getByRole("option").first().innerText();
      await filter.fill(name.split(" ").at(-1)!.toLowerCase());
      await expect(card.getByRole("option").first()).toContainText(name);
      await filter.press("Enter");
      await expect(filter).toHaveValue(name);
      const rows = card.getByRole("listitem");
      await expect.poll(async () => (await rows.allInnerTexts()).every((text) => text.startsWith(name))).toBe(true);
      // Clearing goes back to everyone.
      await card.getByRole("button", { name: /^All players/ }).click();
      await expect(filter).toHaveValue("");
    }
    await expect(
      page
        .getByRole("listitem")
        .filter({ hasText: / passed / })
        .first()
        .getByRole("link", { name: /\w/ }),
    ).toBeVisible();

    await page.getByRole("link", { name: "assists", exact: true }).click();
    await expect(page).toHaveURL(/board=assists/);
    await expect(page.getByRole("heading", { name: "All-time assists leaders" })).toBeVisible();
    await expect(page.getByRole("link", { name: "John Stockton" }).first()).toBeVisible();

    // Wilt Chamberlain's 100-point game tops the single-game list.
    const points = page.getByRole("list", { name: "Most points in a game" });
    await expect(points.getByRole("listitem").first()).toContainText("100");
    await expect(points.getByRole("listitem").first()).toContainText("Wilt Chamberlain");

    // Old Rankings links to the records land on the Records page.
    await page.goto("/zh/rankings?view=records&board=technicalFouls");
    await expect(page).toHaveURL(/\/zh\/records\?view=players&board=technicalFouls$/);
    await expect(page.getByRole("heading", { name: "历史技术犯规榜" })).toBeVisible();
    await expect(page.getByText("技术犯规含季后赛。", { exact: false })).toBeVisible();
  });

  test("team records show seasons, streaks and margins in both languages", async ({ page }) => {
    await page.goto("/en/records");
    await page.getByRole("link", { name: "Team records", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/records\?view=teams$/);
    const best = page
      .getByRole("list", { name: "Season records" })
      .getByRole("listitem")
      .filter({ hasText: "Best record, season" })
      .first();
    await expect(best).toContainText("73–9");
    await expect(best).toContainText("Golden State Warriors");
    await expect(best).toContainText("2015-16 season");
    const margin = page
      .getByRole("list", { name: "Margins and comebacks" })
      .getByRole("listitem")
      .filter({ hasText: "Largest margin of scoring in a quarter" })
      .first();
    await expect(margin).toContainText("Los Angeles Lakers vs Sacramento Kings · 40–4");
    await expect(margin).toContainText("Q1");

    await page.goto("/zh/records?view=teams");
    const streak = page
      .getByRole("list", { name: "连胜与连败" })
      .getByRole("listitem")
      .filter({ hasText: "最长连胜" })
      .first();
    await expect(streak).toContainText("33");
    await expect(streak).toContainText("洛杉矶湖人");
    await expect(streak).toContainText("1971年11月5日 至 1972年1月7日");
  });

  test("player honors are in Chinese, most important first, with years", async ({ page }) => {
    await page.goto("/zh/players/1966");
    const honors = page.getByRole("list", { name: "荣誉" });
    const items = honors.getByRole("listitem");
    await expect(items.first()).toContainText("常规赛MVP");
    await expect(items.first()).toContainText("2009, 2010, 2012, 2013");
    await expect(honors.getByText("全明星", { exact: true })).toBeVisible();
    await expect(honors.getByText("NBA 75大球星")).toBeVisible();
  });

  test("profile saves name, phone and travel memberships", async ({ page }) => {
    await page.goto("/en/profile");
    await page.getByLabel("Name", { exact: true }).fill("E2E Tester");
    await page.getByLabel("Phone", { exact: true }).fill("+1 415 555 0123");
    await page.getByLabel("Member number").first().fill("ab 123456");
    await page.getByLabel("Status").first().selectOption("gold");
    await page.getByLabel("Member number").last().fill("123456789");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("Saved");

    await page.reload();
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue("E2E Tester");
    await expect(page.getByLabel("Member number").first()).toHaveValue("AB123456");
    await expect(page.getByLabel("Status").first()).toHaveValue("gold");

    await page.getByLabel("Phone", { exact: true }).fill("not a phone");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("digits");
  });
});

test.describe("transactions", () => {
  test("the feed filters by year, month and team, and pages through", async ({ page }) => {
    await page.goto("/en/transactions?year=2025");
    await expect(page.getByRole("heading", { level: 1, name: "Transactions" })).toBeVisible();
    await expect(page.getByText(/^1-25 of \d+$/)).toBeVisible();
    // A whole year is many pages; the next one follows the filters.
    await page.getByRole("link", { name: "Page 2", exact: true }).click();
    await expect(page).toHaveURL(/year=2025&page=2/);
    await expect(page.getByText(/^26-50 of \d+$/)).toBeVisible();

    await page.getByRole("combobox", { name: "Month" }).selectOption("2");
    await expect(page).toHaveURL(/year=2025&month=2$/);
    await expect(page.getByText(/^Feb \d+$|, Feb \d+$/).first()).toBeVisible();
    // Every entry's date (the freshness stamp's time aside).
    await expect(page.locator("time:not([data-freshness] time)").filter({ hasNotText: "Feb" })).toHaveCount(0);

    await page.getByRole("combobox", { name: "Team" }).selectOption({ label: "Los Angeles Lakers" });
    await expect(page).toHaveURL(/year=2025&month=2&team=13$/);
    // A note with a signing and a release has both tags.
    const both = page.getByRole("listitem").filter({ hasText: "John Goodwin" });
    await expect(both.getByText("Signing", { exact: true })).toBeVisible();
    await expect(both.getByText("Release", { exact: true })).toBeVisible();
    // February 2025: the Lakers traded for Luka Doncic. ESPN files it under Dallas, which the row shows.
    await expect(page.getByRole("link", { name: "Luka Doncic" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Mavericks" }).first()).toBeVisible();
    // Both sides of the trade: what the Lakers get, and what Dallas gets.
    await expect(page.getByText("Lakers get").first()).toBeVisible();
    await expect(page.getByText("Mavericks get").first()).toBeVisible();

    // Tags filter, and say how many notes each would show.
    const tags = page.getByRole("group", { name: "Type" });
    await tags.getByRole("button", { name: /^Trade \d+$/ }).click();
    await expect(page).toHaveURL(/team=13&kind=trade$/);
    await expect(tags.getByRole("button", { name: /^Trade/ })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("listitem").filter({ hasText: "John Goodwin" })).toHaveCount(0);
    await tags.getByRole("button", { name: "All", exact: true }).click();
    await expect(page).toHaveURL(/team=13$/);
  });

  test("notes are in Chinese with Chinese names, on the feed, Today and team pages", async ({ page }) => {
    await page.goto("/zh/transactions?year=2025&month=2&team=13");
    await expect(page.getByRole("heading", { level: 1, name: "交易动态" })).toBeVisible();
    // Filed under Dallas only, and found from the Lakers' side.
    await expect(page.getByText("湖人得到").first()).toBeVisible();
    await expect(page.getByText("独行侠得到").first()).toBeVisible();
    // Players with photos show them.
    await expect(page.locator('img[src*="3945274"]').first()).toBeVisible();
    await expect(page.getByRole("link", { name: "卢卡·东契奇" }).first()).toHaveAttribute(
      "href",
      "/zh/players/3945274",
    );

    // Today's 交易与签约: only the last two weeks (14 days counting today).
    await page.goto("/zh");
    const recent = page.getByRole("region", { name: "交易与签约" });
    await expect(recent).toBeVisible();
    const since = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10);
    for (const day of await recent.locator("time").evaluateAll((ts) => ts.map((x) => x.getAttribute("datetime")!)))
      expect(day >= since, day).toBe(true);

    await page.goto("/zh/teams/13");
    await page.getByRole("link", { name: "全部动态" }).click();
    await expect(page).toHaveURL(/\/zh\/transactions\?year=\d{4}&team=13$/);
    await expect(page.getByRole("combobox", { name: "球队" })).toHaveValue("13");
  });

  test("a trade every team noted is one item, named as multi-team, with ESPN's notes as its source", async ({
    page,
  }) => {
    await page.goto("/zh/transactions?year=2025&month=2&team=6");
    // Dallas and Utah each noted the Doncic trade; it shows once, as the three-team trade it was.
    const label = page.getByText(/^三方交易：/);
    await expect(label).toHaveCount(1);
    for (const team of ["独行侠", "湖人", "爵士"]) await expect(label).toContainText(team);
    // The innermost item holding the label: the trade itself, not its day.
    const trade = page.getByRole("listitem").filter({ has: label }).last();
    await expect(trade.getByText("爵士得到")).toBeVisible();
    // Its source: both teams' notes as ESPN wrote them, each linking to the team's page on ESPN.
    await trade.getByText("来源：ESPN原文").click();
    await expect(trade.getByText(/Received G Max Christie/)).toBeVisible();
    const links = trade.getByRole("link", { name: /在ESPN查看该队交易记录/ });
    await expect(links).toHaveCount(2);
    await expect(links.first()).toHaveAttribute(
      "href",
      /^https:\/\/www\.espn\.com\/nba\/team\/transactions\/_\/name\/\w+\/season\/2025$/,
    );

    // The feed covers five years; an older one shows this year.
    await page.goto("/zh/transactions?year=2010");
    const year = page.getByRole("combobox", { name: "年份" });
    await expect(year.locator("option")).toHaveCount(5);
    await expect(year).toHaveValue(String(new Date().getFullYear()));
  });
});

test.describe("salaries", () => {
  test("team payrolls and player salaries rank by season, filter by team, and show on team and player pages", async ({
    page,
  }, testInfo) => {
    await page.goto("/zh/salaries");
    await expect(page.getByRole("heading", { level: 1, name: "薪资" })).toBeVisible();
    // Every team's payroll, ranked.
    await expect(page.locator("tbody tr")).toHaveCount(30);
    // This season: the cap's lines, and where each team sits against them.
    for (const line of ["工资下限", "工资帽", "奢侈税线", "第一土豪线", "第二土豪线"])
      await expect(page.getByRole("term").filter({ hasText: line }).first()).toBeVisible();
    // The terms, explained under the table.
    await expect(page.getByRole("heading", { name: "术语说明" })).toBeVisible();
    const tiers = /^(低于工资下限|有薪资空间|超出工资帽|超出奢侈税线|超出第一土豪线|超出第二土豪线)$/;
    await expect(page.locator("tbody").getByText(tiers).filter({ visible: true })).toHaveCount(30);
    await expect(page.getByRole("link", { name: /工资帽：NBA官方/ })).toHaveAttribute(
      "href",
      /^https:\/\/www\.nba\.com\/news\/nba-salary-cap-\d{4}-\d{2}-season$/,
    );
    const season = page.getByRole("combobox", { name: "赛季" });
    // The five seasons ahead (signed contracts), this one and the four before.
    await expect(season.locator("option")).toHaveCount(10);
    await expect(season.locator("optgroup")).toHaveCount(2);
    await season.selectOption({ label: "2023-24" });
    await expect(page).toHaveURL(/season=2024/);
    // Past seasons have ESPN's lists only, so no cap positions.
    await expect(page.getByRole("term")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /来源：ESPN薪资榜 2023-24/ })).toHaveAttribute(
      "href",
      "https://www.espn.com/nba/salaries/_/year/2024",
    );

    // A team's player count (wider screens; phones keep rank, team and payroll) leads to its players that season.
    if (testInfo.project.name === "desktop") {
      await page.locator('tbody tr a[href*="view=players"]').first().click();
      await expect(page).toHaveURL(/season=2024&view=players&team=\d+/);
      await expect(page.getByRole("combobox", { name: "球队" })).not.toHaveValue("");
    }

    // A season ahead: Spotrac's projected lines, marked as such, and every team's position against them.
    await page.goto("/zh/salaries?season=2028");
    await expect(page.getByText("预估").first()).toBeVisible();
    await expect(page.locator("tbody").getByText(tiers).filter({ visible: true })).toHaveCount(30);
    await expect(page.getByRole("link", { name: /预估工资帽：Spotrac/ })).toHaveAttribute(
      "href",
      "https://www.spotrac.com/nba/cap",
    );

    // Choosing a team happens in the browser; the address keeps it.
    await page.goto("/zh/salaries?view=players");
    await expect(page.getByText(/^第1-50名，共\d+人$/)).toBeVisible();
    await page.getByRole("combobox", { name: "球队" }).selectOption({ label: "金州勇士" });
    await expect(page).toHaveURL(/view=players&team=9$/);
    await expect(page.getByRole("link", { name: "斯蒂芬·库里" })).toBeVisible();
    await expect(page.locator("tbody tr").filter({ hasNotText: "勇士" })).toHaveCount(0);

    // Contract tags: next season's options and next summer's free agents, which the contract filter picks.
    await page.getByRole("combobox", { name: "球队" }).selectOption({ label: "全部球队" });
    const contract = page.getByRole("combobox", { name: "合同" });
    for (const [filter, tag] of [
      ["受限自由球员（RFA）", "RFA"],
      ["下赛季球员选项", "球员选项"],
    ]) {
      await contract.selectOption({ label: filter });
      await expect(page.locator("tbody tr").first()).toBeVisible();
      await expect(page.locator("tbody tr").filter({ hasNotText: tag })).toHaveCount(0);
    }
    await expect(page).toHaveURL(/contract=playerOption/);
    // Nikola Jokic has a player option for next season.
    await contract.selectOption({ label: "全部合同" });
    // This season and the five after it, with position and age.
    const headers = page.locator("thead th");
    await expect(headers).toContainText(["排名", "位置", "年龄"]);
    await expect(headers.filter({ hasText: /^\d{4}-\d{2}$/ })).toHaveCount(6);
    // Nikola Jokic: a player option next season, then unrestricted free agency.
    const jokic = page.locator("tbody tr").filter({ hasText: "尼古拉·约基奇" });
    await expect(jokic).toContainText("球员选项");
    await expect(jokic).toContainText("UFA");
    // Search takes English or Chinese names, accents or not; the address keeps it.
    const search = page.getByRole("searchbox", { name: "搜索球员" });
    await search.fill("doncic");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(page.locator("tbody tr")).toContainText("卢卡·东契奇");
    await expect(page).toHaveURL(/q=doncic/);
    await search.fill("约基奇");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await search.fill("zzzz");
    await expect(page.getByText("没有符合条件的球员")).toBeVisible();

    await page.goto("/zh/teams/9");
    await expect(page.getByText(/^联盟第\d+ · \d+名球员$/)).toBeVisible();
    const history = page.locator("li").filter({ hasText: /^2022-23/ });
    await expect(history).toContainText(/亿美元第\d+$/);

    await page.goto("/en/players/3975");
    await expect(page.getByText(/^\d{4}-\d{2} · No\. \d+ in the league$/).filter({ visible: true })).toBeVisible();
  });
});

test.describe("salaries everywhere", () => {
  /** A team's players on the Salaries page for a season: name to salary. */
  async function salariesPage(page: Page, team: string, season?: number) {
    await page.goto(`/zh/salaries?view=players&team=${team}${season ? `&season=${season}` : ""}`);
    await expect(page.locator("tbody tr").first()).toBeVisible();
    // The salary: the season's column in the current season's contract table, else the last one.
    return new Map(
      await page.locator("table").evaluate((table) => {
        const headers = [...table.querySelectorAll("thead th")].map((th) => th.textContent!.trim());
        const column = headers.findIndex((h) => /^\d{4}-\d{2}$/.test(h));
        return [...table.querySelectorAll("tbody tr")].map((r) => {
          const cells = [...r.children];
          return [
            r.querySelector("a")!.textContent!,
            cells[column >= 0 ? column : cells.length - 1].textContent!,
          ] as const;
        });
      }),
    );
  }

  test("team and player pages show the Salaries page's numbers", async ({ page }) => {
    // About twenty page loads, each to its last streamed card: more than the default 30 s allows on a busy run.
    test.slow();
    const listed = await salariesPage(page, "9");
    await page.goto("/zh/teams/9");
    const roster = page.getByRole("region", { name: "阵容" });
    // Every player the Salaries page has, with its amount (players ESPN's roster has no contract for too).
    for (const [name, salary] of listed) {
      const row = roster.getByRole("row").filter({ hasText: name });
      await expect(row, name).toContainText(salary);
    }

    // Stephen Curry's page: each season the Salaries page offers that he's paid in, with the same amount (the
    // seasons ahead too).
    for (const season of [2023, 2024, 2025, 2026, 2027, 2028, 2029]) {
      const amounts = await salariesPage(page, "9", season);
      const curry = amounts.get("斯蒂芬·库里")!;
      await page.goto("/zh/players/3975");
      const row = page.locator("li").filter({ hasText: new RegExp(`^${season - 1}-${String(season).slice(2)}`) });
      await expect(row.filter({ visible: true })).toContainText(curry);
    }
    // His contract ends after 2028-29 (a player option), so 2029-30 is free agency.
    await expect(
      page
        .locator("li")
        .filter({ hasText: /^2029-30/ })
        .filter({ visible: true }),
    ).toContainText("UFA");

    // The Warriors' payroll on their page, each season the same as the Salaries page's (the seasons ahead too).
    for (const season of [2025, 2027, 2028, 2031]) {
      await page.goto(`/zh/salaries?season=${season}`);
      // Every team, those with little or nothing signed that far ahead too.
      await expect(page.locator("tbody tr")).toHaveCount(30);
      const payroll = await page
        .locator("tbody tr")
        .filter({ hasText: "金州勇士" })
        .locator("td")
        .nth(2)
        .locator("span")
        .first()
        .textContent();
      await page.goto("/zh/teams/9");
      const row = page.locator("li").filter({ hasText: new RegExp(`^${season - 1}-${String(season).slice(2)}`) });
      await expect(row.filter({ visible: true }), String(season)).toContainText(payroll!);
    }
  });
});

test.describe("today", () => {
  test("the league's games are the reader's day, away and home marked, with how they stand", async ({ page }) => {
    await page.goto("/zh");
    const board = page.getByRole("region", { name: "今日联盟赛况" });
    await expect(board).toBeVisible();
    const games = board.getByRole("listitem");
    if ((await games.count()) === 0) {
      await expect(board).toContainText("今天没有 NBA 比赛");
      return;
    }
    // Each game: the away team (客) above the home team (主).
    for (const game of await games.all()) {
      const links = game.getByRole("link");
      await expect(links.nth(0)).toContainText("客");
      await expect(links.nth(1)).toContainText("主");
    }
    // Over, on, or a tip-off time in the reader's zone ("19:30"), never ESPN's Eastern "7:30 PM EST".
    const statuses = await games.evaluateAll((items) => items.map((li) => li.lastElementChild!.textContent!));
    for (const status of statuses) expect(status).toMatch(/^(已结束|第\d节|中场休息|加时|第\d个加时|\d{1,2}:\d{2})/);
    const allOver = statuses.every((s) => s.startsWith("已结束"));
    await expect(board.getByText("今日比赛已全部结束")).toHaveCount(allOver ? 1 : 0);
  });

  test.describe("in Shanghai", () => {
    test.use({ timezoneId: "Asia/Shanghai" });

    test("tip-off times are in the reader's time zone, with its name", async ({ page, context, baseURL }) => {
      // The time zone the device reports, as TimeZoneSync saves it.
      await context.addCookies([{ name: "si-tz", value: "Asia/Shanghai", url: baseURL! }]);
      const { rows } = (await (await page.request.get("/api/scoreboard?locale=zh")).json()) as {
        rows: { state: string; start: string; status: string; zone?: { name: string; offset: string } }[];
      };
      const shanghai = new Intl.DateTimeFormat("zh-CN", {
        hour: "numeric",
        minute: "2-digit",
        timeZone: "Asia/Shanghai",
      });
      for (const r of rows)
        if (r.state === "pre") {
          expect(r.status).toBe(shanghai.format(new Date(r.start)));
          expect(r.zone).toEqual({ name: "北京时间", offset: "UTC+8" });
        } else expect(r.zone).toBeUndefined();

      const ahead = rows.filter((r) => r.state === "pre").length;
      test.skip(!ahead, "No game still to come today");
      await page.goto("/zh");
      const board = page.getByRole("region", { name: "今日联盟赛况" });
      const zones = board.getByText("北京时间", { exact: true });
      await expect(zones).toHaveCount(ahead);
      await expect(zones.first()).toHaveAttribute("title", "UTC+8");
      // On its own line under the time, which stays on one line too.
      for (const part of await board.getByRole("listitem").locator("> div:last-child > span").all()) {
        const { height, line } = await part.evaluate((el) => ({
          height: el.getBoundingClientRect().height,
          line: parseFloat(getComputedStyle(el).lineHeight),
        }));
        expect(height, (await part.textContent()) ?? "").toBeLessThan(line * 1.5);
      }
    });
  });

  // In the league's own day, so there is a game not over yet whenever there are games today (see leagueDay).
  test.describe("in New York", () => {
    test.use({ timezoneId: LEAGUE_ZONE });

    test("live scores update in place, the clock under the quarter, lined up from game to game", async ({
      page,
      context,
      baseURL,
    }) => {
      await leagueDay(context, baseURL!);
      // Today's real games, turned live with the widest statuses there are, as the scoreboard's next check returns.
      const { rows } = (await (await page.request.get("/api/scoreboard?locale=zh")).json()) as {
        rows: { state: string; start: string; status: string; sides: { score?: string }[] }[];
      };
      test.skip(!rows.some((r) => r.state !== "post"), "No game still to come or on today");
      const statuses = [
        { status: "第1节", clock: "10:49" },
        { status: "第2个加时", clock: "4:59" },
        { status: "中场休息" },
        { status: "第4节结束" },
      ];
      const live = rows.map((r, i) => ({
        ...r,
        // A game still to come carries its tip-off's time zone; a game on shows none.
        zone: undefined,
        state: "in",
        ...statuses[i % statuses.length],
        sides: r.sides.map((s, j) => ({ ...s, score: String(100 + 10 * i + j) })),
      }));
      await page.route("**/api/scoreboard?*", (route) => route.fulfill({ json: { rows: live } }));
      // Past every tip-off, so a game still listed as to come is due and the scoreboard checks at once.
      await page.clock.install({ time: Math.max(Date.now(), ...rows.map((r) => Date.parse(r.start))) + 60_000 });
      await page.goto("/zh");
      const board = page.getByRole("region", { name: "今日联盟赛况" });
      await expect(board.getByRole("listitem").first()).toBeVisible();
      await page.clock.runFor(1_000);
      const games = board.getByRole("listitem");
      await expect(games.first().locator("> div:last-child")).toHaveText("第1节10:49");
      await expect(board.getByText("100", { exact: true })).toBeVisible();
      // Each part on one line, and the status column the same width in every game, so the scores line up.
      for (const part of await games.locator("> div:last-child > span").all()) {
        const { height, line } = await part.evaluate((el) => ({
          height: el.getBoundingClientRect().height,
          line: parseFloat(getComputedStyle(el).lineHeight),
        }));
        expect(height, (await part.textContent()) ?? "").toBeLessThan(line * 1.5);
      }
      const widths = await games.evaluateAll((items) => items.map((li) => li.lastElementChild!.clientWidth));
      expect(new Set(widths).size).toBe(1);
    });
  });
});

test.describe("trending", () => {
  test("shows each platform's NBA entries tagged with teams and players, and the top bar alerts to new ones", async ({
    page,
  }) => {
    // A returning reader who hasn't seen today's lists: what is on them counts as new.
    await page.goto("/zh");
    await page.evaluate(() => {
      localStorage.setItem("trending:seen", "{}");
      localStorage.setItem("trending:announced", "{}");
    });
    await page.reload();
    // Into Trending from the notifications panel, which works on phones and desktops alike.
    await page.getByRole("button", { name: /^通知/ }).filter({ visible: true }).click();
    await page.getByRole("dialog", { name: "通知" }).getByRole("link", { name: "查看全部热搜" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "热搜" })).toBeVisible();
    // Chinese lists first for Chinese readers; a list with no NBA story right now, or that can't be read, has no card.
    // The lists are read live from each site; Hupu's, served from China, takes about 5 seconds. Its card comes
    // first, after the top trends (when the news job has ranked them).
    const cards = page.getByRole("heading", { level: 2 }).filter({ hasNotText: "重点热搜" });
    await expect(cards.first()).toHaveText("虎扑 NBA", { timeout: 30_000 });
    await expect(page.getByText("此刻榜单上没有 NBA 话题")).toHaveCount(0);
    await expect(page.getByText("暂时读不到这个榜单")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 2, name: "未收录" })).toBeVisible();

    // Hupu's NBA board: its most discussed threads, linking out, tagged with our team and player pages.
    // Its first five, the rest behind "show all".
    const card = page.locator(".glass").filter({ has: page.getByRole("heading", { level: 2, name: "虎扑 NBA" }) });
    const hupu = card.locator("li").filter({ has: page.locator('a[href^="https://bbs.hupu.com/"]') });
    await expect(hupu).toHaveCount(20);
    await expect(hupu.filter({ visible: true })).toHaveCount(5);
    await card.getByRole("button", { name: "展开全部（20）" }).click();
    await expect(hupu.filter({ visible: true })).toHaveCount(20);
    await expect(page.locator('ol a[href*="/zh/teams/"], ol a[href*="/zh/players/"]').first()).toBeVisible();
    // Who, and for a game story when, where and how.
    await expect(page.locator("dt").filter({ hasText: /^谁$/ }).first()).toBeVisible();

    // Seeing the page leaves nothing unread.
    await expect(page.getByRole("button", { name: /条未读/ })).toHaveCount(0);
  });

  // What she reads is kept on her account, so these start from an account of their own with nothing read.
  ownTest(
    "on Trending nothing stays unread, even an entry the page's own read of the lists missed",
    async ({ page, account }) => {
      // The alert and the page read the lists at different moments: here the alert finds one the page doesn't list.
      let checks = 0;
      await page.route("**/api/trending", (route) => {
        checks++;
        return route.fulfill({
          json: { items: [{ key: "douyin:e2e-not-on-page", platform: "douyin", title: "E2E 页面上没有的话题" }] },
        });
      });
      await freshBrowser(page);
      await page.goto("/zh/trending");
      await expect(page.getByRole("heading", { level: 1, name: "热搜" })).toBeVisible();
      await expect.poll(() => checks).toBeGreaterThan(0);
      const bell = page.getByRole("button", { name: /^通知/ }).filter({ visible: true });
      await expect(bell).toHaveAccessibleName("通知");
      // Read on her account, so it stays read elsewhere, and on her other devices.
      await expect.poll(() => readKeys(account)).toEqual(["trending:douyin:e2e-not-on-page"]);
      await page.getByRole("link", { name: "日程" }).filter({ visible: true }).first().click();
      await expect(page).toHaveURL(/\/zh\/calendar$/);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(bell).toHaveAccessibleName("通知");
    },
  );

  ownTest(
    "new entries are notifications that say what they are, and the toast goes once the reader opens Trending",
    async ({ page, account }) => {
      // Two new entries, from a list the alert watches, whatever is on the lists today.
      await mockAlerts(page, 2);
      await freshBrowser(page);
      await page.reload();
      const toast = page.getByRole("status").filter({ hasText: "E2E 测试话题 1" });
      await expect(toast).toBeVisible();
      await expect(toast).toHaveCount(1);
      await expect(toast).toContainText("抖音热榜 · 新上榜");
      await expect(toast).toContainText("另有 1 条");

      // The bell: two unread, each with where it trends and what it says.
      const bell = page.getByRole("button", { name: /^通知/ }).filter({ visible: true });
      await expect(bell).toHaveAccessibleName("通知，2 条未读");
      await bell.click();
      const panel = page.getByRole("dialog", { name: "通知" });
      for (const title of ["E2E 测试话题 1", "E2E 测试话题 2"])
        await expect(panel.getByRole("link").filter({ hasText: title })).toContainText("抖音热榜 · 新上榜");
      // The panel has what the toast said, so the toast steps aside. Opening it reads nothing by itself.
      await expect(toast).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await bell.click();

      // Into Trending from the panel, not the toast: the toast still goes, and stays gone on the next tab.
      await panel.getByRole("link").filter({ hasText: "E2E 测试话题 1" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "热搜" })).toBeVisible();
      await expect(panel).toHaveCount(0);
      await expect(toast).toHaveCount(0);
      await expect(bell).toHaveAccessibleName("通知");
      await page.getByRole("link", { name: "日程" }).filter({ visible: true }).first().click();
      await expect(page).toHaveURL(/\/zh\/calendar$/);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(toast).toHaveCount(0);
      // Opening Trending read both, on her account. Waited for here, too: the second is saved a moment later, and
      // saved after this test it landed on the next test's fresh account (one fewer unread there, on and off in CI).
      await expect.poll(() => readKeys(account)).toEqual(["trending:douyin:e2e-1", "trending:douyin:e2e-2"]);
    },
  );

  ownTest(
    "an item the mouse rests on loses its dot and the count drops, for good; passing over it reads nothing",
    async ({ page, account }, testInfo) => {
      test.skip(testInfo.project.name !== "desktop", "hovering needs a mouse");
      // The clock is the test's, so how long the mouse rests is exact.
      await page.clock.install();
      await mockAlerts(page, 3);
      await freshBrowser(page);
      await page.reload();
      await page.clock.runFor(2_000); // the alert's first check
      const bell = page.getByRole("button", { name: /^通知/ }).filter({ visible: true });
      await expect(bell).toHaveAccessibleName("通知，3 条未读");
      await bell.click();
      const panel = page.getByRole("dialog", { name: "通知" });
      const row = (n: number) => panel.getByRole("link").filter({ hasText: new RegExp(`E2E 测试话题 ${n}$`) });
      const dot = (n: number) => row(n).getByRole("img", { name: "未读" });
      await expect(dot(1)).toBeVisible();

      // Passing over the second on the way to the first reads neither.
      await row(2).hover();
      await page.clock.runFor(100);
      await row(1).hover();
      await page.clock.runFor(100);
      await expect(dot(2)).toBeVisible();
      await expect(dot(1)).toBeVisible();
      // Resting on the first reads it: its dot goes, the count drops, and it keeps its place in the list.
      await page.clock.runFor(300);
      await expect(dot(1)).toHaveCount(0);
      await expect(dot(2)).toBeVisible();
      await expect(bell).toHaveAccessibleName("通知，2 条未读");
      await expect(panel.getByRole("listitem").first()).toContainText("E2E 测试话题 1");
      await expect(row(1).locator("span.line-clamp-2")).not.toHaveClass(/font-semibold/);

      // Saved on her account, so it is still read after a reload.
      await page.clock.runFor(500);
      await expect.poll(() => readKeys(account)).toEqual(["trending:douyin:e2e-1"]);
      await page.reload();
      await page.clock.runFor(2_000);
      await expect(bell).toHaveAccessibleName("通知，2 条未读");
      await bell.click();
      await expect(dot(1)).toHaveCount(0);
      // Read first, last in the list now.
      await expect(panel.getByRole("listitem").last()).toContainText("E2E 测试话题 1");

      // Mark all read clears the rest.
      await panel.getByRole("button", { name: "全部已读" }).click();
      await expect(panel.getByRole("img", { name: "未读" })).toHaveCount(0);
      await expect(bell).toHaveAccessibleName("通知");
      await expect(panel.getByRole("button", { name: "全部已读" })).toHaveCount(0);
      await page.clock.runFor(500);
      await expect.poll(() => readKeys(account)).toHaveLength(3);
    },
  );

  ownTest(
    "on a phone, a tap reads an item, and so does scrolling it into view in the open list",
    async ({ page, account }, testInfo) => {
      test.skip(testInfo.project.name !== "phone", "touch");
      await page.clock.install();
      await mockAlerts(page, 20);
      await freshBrowser(page);
      await page.reload();
      await page.clock.runFor(2_000);
      const bell = page.getByRole("button", { name: /^通知/ }).filter({ visible: true });
      await expect(bell).toHaveAccessibleName("通知，20 条未读");
      // A tapped item's link is held back here, so its panel stays to be looked at.
      await page.evaluate(() =>
        document.addEventListener(
          "click",
          (e) => (e.target as Element).closest("[data-key]") && e.preventDefault(),
          true,
        ),
      );
      await bell.tap();
      const panel = page.getByRole("dialog", { name: "通知" });
      const row = (n: number) => panel.getByRole("link").filter({ hasText: new RegExp(`E2E 测试话题 ${n}$`) });
      const dot = (n: number) => row(n).getByRole("img", { name: "未读" });
      await expect(dot(1)).toBeVisible();

      // A tap reads it at once, and saves it at once: it may well take her to another page.
      await row(2).tap();
      await expect(dot(2)).toHaveCount(0);
      await expect(dot(1)).toBeVisible();
      await expect.poll(() => readKeys(account)).toEqual(["trending:douyin:e2e-2"]);
      await page.goto("/zh/calendar");
      await page.clock.runFor(2_000);
      await bell.tap();

      // The items in view are read after a moment there; the last, below the fold, isn't, until it is scrolled to.
      await expect(dot(20)).toBeAttached();
      await expect(row(20)).not.toBeInViewport({ ratio: 0.75 });
      await page.clock.runFor(1_200);
      await expect(dot(1)).toHaveCount(0);
      await expect(dot(20)).toBeAttached();
      await row(20).scrollIntoViewIfNeeded();
      await page.clock.runFor(500);
      await expect(dot(20)).toBeAttached(); // not yet: only just shown
      await page.clock.runFor(800);
      await expect(dot(20)).toHaveCount(0);
      await page.clock.runFor(500);
      await expect.poll(async () => (await readKeys(account)).includes("trending:douyin:e2e-20")).toBe(true);
    },
  );
});

/** The alert finds `n` new entries on Douyin's list, "E2E 测试话题 1" first. */
async function mockAlerts(page: Page, n: number) {
  await page.route("**/api/trending", (route) =>
    route.fulfill({
      json: {
        items: Array.from({ length: n }, (_, i) => ({
          key: `douyin:e2e-${i + 1}`,
          platform: "douyin",
          title: `E2E 测试话题 ${i + 1}`,
        })),
      },
    }),
  );
}

/** A returning reader in this browser who hasn't seen today's lists: what is on them counts as new. */
async function freshBrowser(page: Page) {
  await page.goto("/zh/calendar");
  await page.evaluate(() => {
    localStorage.setItem("trending:seen", "{}");
    localStorage.setItem("trending:announced", "{}");
  });
}

/** The notifications read on her account, in key order. */
async function readKeys(account: { admin: ReturnType<typeof adminClient>; id: string }): Promise<string[]> {
  const { data } = await account.admin.from("notification_reads").select("key").eq("user_id", account.id);
  return (data ?? []).map((r) => r.key).sort();
}

test.describe("calendar", () => {
  // Tests that save data use an account of their own (see own-account.ts), so they run on every device, alone.
  ownTest(
    "adds an interview from the button beside Add games, and it shows on its day",
    async ({ page, account }, testInfo) => {
      void account;
      await page.goto("/zh/calendar");
      // Side by side in the header: 添加日程 and 添加比赛.
      const header = page
        .locator("header, div")
        .filter({ has: page.getByRole("button", { name: "添加比赛" }) })
        .last();
      await header.getByRole("button", { name: "添加日程" }).click();
      const dialog = page.getByRole("dialog", { name: "添加日程" });
      await expect(dialog.getByRole("button", { name: "采访", pressed: true })).toBeVisible();
      await dialog.getByLabel("标题").fill("E2E 采访詹姆斯");
      await dialog.getByRole("button", { name: "保存" }).click();
      await expect(dialog).toBeHidden();
      // On today, in the month and in the day's list.
      // A phone's day block has room for the interview's icon only.
      if (testInfo.project.name !== "phone") await expect(page.getByText("E2E 采访詹姆斯").first()).toBeVisible();
      await expect(page.locator("[data-day]").filter({ hasText: "E2E 采访詹姆斯" })).toHaveCount(1);

      await page.goto("/zh");
      await expect(page.getByRole("button", { name: "添加日程" })).toBeVisible();
    },
  );

  ownTest("picks a game team first, shows it with its trip and weather, and removes it", async ({ page, account }) => {
    void account;
    await page.goto("/en/calendar");
    await page.getByRole("button", { name: "Add games" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("button", { name: /Celtics/ }).click();
    await expect(sheet.getByRole("heading", { name: "Celtics games" })).toBeVisible();
    const first = sheet.getByRole("button", { pressed: false }).filter({ hasText: /Add$/ }).first();
    await first.click();
    await expect(sheet.getByRole("button", { pressed: true })).toHaveCount(1);
    // Every game also shows its tip-off in Beijing time.
    await expect(first).toContainText(/BJ \d+\/\d+ \d+:\d\d [AP]M/);
    await sheet.getByRole("button", { name: "All teams" }).click();
    await expect(sheet.getByRole("button", { name: /Celtics/ })).toContainText("1");
    await page.keyboard.press("Escape");

    // The game lands on its day, this month or a later one.
    const gameDay = page.getByRole("button", { name: /, 1 game/ });
    const month = page.getByRole("heading", { level: 2, name: /^[A-Z][a-z]+ \d{4}$/ });
    for (let i = 0; i < 3 && !(await gameDay.count()); i++) {
      const shown = await month.textContent();
      await page.getByRole("link", { name: "Next month" }).click();
      // The next month is in once its name is (waiting for the network to go quiet can stall on background reads).
      await expect(month).not.toHaveText(shown ?? "");
    }
    // The game day is a highlighted work day, and so is the rest of its trip when it's away from home.
    await expect(gameDay.first()).toHaveAttribute("data-work-day", "true");
    await gameDay.first().click();
    await expect(page.getByText(/Celtics/).first()).toBeVisible();
    // A trip card, or a home game card when the game is in the home city.
    await expect(page.getByRole("region", { name: / trip$|, at home$/ })).toBeVisible();
    await expect(page.getByText(/^Beijing \w{3}, \w{3} \d+, \d+:\d\d [AP]M$/)).toBeVisible();

    // The Chinese calendar gives the same game in Beijing time too.
    await page.goto(page.url().replace("/en/", "/zh/"));
    await page
      .getByRole("button", { name: /1 场比赛/ })
      .first()
      .click();
    await expect(page.getByText(/^北京时间 \d+月\d+日周. \d\d:\d\d$/)).toBeVisible();
    await page.goto(page.url().replace("/zh/", "/en/"));
    await page
      .getByRole("button", { name: /, 1 game/ })
      .first()
      .click();

    await page.getByRole("button", { name: "Remove from my calendar" }).click();
    await expect(page.getByRole("button", { name: "Remove from my calendar" })).toHaveCount(0);
    // Saved in the background: gone after a reload once it is (the page sends other requests of its own, so
    // which one is the save can't be told by waiting for one).
    await expect(async () => {
      await page.reload();
      await expect(page.locator("[data-day]").first()).toBeVisible();
      await expect(page.getByRole("button", { name: /, 1 game/ })).toHaveCount(0, { timeout: 1_000 });
    }).toPass();
  });

  test("shows NBA key dates in English and Chinese and opens the team picker", async ({ page }, testInfo) => {
    // A tap on a phone opens the day in a sheet; a click elsewhere holds its card open.
    const phone = testInfo.project.name === "phone";
    const openDay = async (name: RegExp, text: string) => {
      const day = page.getByRole("button", { name });
      await (phone ? day.tap() : day.click());
      const details = page.getByRole("dialog", { name: /Feb|2月/ });
      await expect(details.getByText(text)).toBeVisible();
      if (phone) {
        await page.keyboard.press("Escape");
        await expect(details).toBeHidden();
      }
    };
    await page.goto("/en/calendar?month=2027-02");
    await openDay(/Feb 11, 2027/, "Trade deadline");
    await openDay(/Feb 20, 2027/, "All-Star Weekend, Phoenix");
    await page.goto("/zh/calendar?month=2027-02");
    await openDay(/2027年2月11日/, "交易截止日");
    await page.getByRole("button", { name: "添加比赛" }).click();
    await expect(page.getByRole("dialog").getByRole("button", { name: /凯尔特人/ })).toBeVisible();
  });

  test("shows a day's details on hover, and a click holds them open", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "hovering needs a mouse");
    await page.goto("/en/calendar?month=2027-02");
    const card = page.getByRole("dialog", { name: "Thursday, Feb 11" });
    await page.getByRole("button", { name: /Feb 11, 2027/ }).hover();
    await expect(card.getByText("Trade deadline")).toBeVisible();
    // Over the card it stays, so its buttons can be reached; off both, it goes.
    await card.hover();
    await expect(card).toBeVisible();
    await page.getByRole("heading", { level: 1 }).hover();
    await expect(card).toBeHidden();

    await page.getByRole("button", { name: /Feb 11, 2027/ }).click();
    await page.getByRole("heading", { level: 1 }).hover();
    await expect(card).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
  });
});

test.describe("home city and holidays", () => {
  // Every test here has an account of its own (see own-account.ts): fresh profile defaults, nothing saved, and
  // nothing another test or run can change under it.
  ownTest("the home city takes English or Chinese and refuses places that don't exist", async ({ page, account }) => {
    void account;
    const city = page.getByLabel("Home city");
    const save = () => page.getByRole("button", { name: "Save", exact: true }).click();
    await page.goto("/en/profile");
    await expect(city).toHaveValue("San Francisco");
    await city.fill("Qqqzzzville");
    await save();
    const alert = page.getByRole("main").getByRole("alert");
    // The lookup may retry once after a 5-second timeout.
    await expect(alert).toContainText(/couldn't find that city|couldn't look up the city/, { timeout: 15_000 });
    // Open-Meteo is sometimes unreachable from CI runners; the form then says so, and the rest needs the lookup.
    test.skip(
      (await alert.textContent())?.includes("couldn't look up") ?? false,
      "Open-Meteo's city lookup was unreachable; the form showed its outage message",
    );
    await page.reload();
    await city.fill("Los Angeles");
    await save();
    // Each save looks the city up first (see above).
    await expect(page.getByText("Saved").first()).toBeVisible({ timeout: 15_000 });
    await page.reload();
    await expect(city).toHaveValue("Los Angeles");

    await page.goto("/zh/profile");
    await page.getByLabel("所在城市").fill("旧金山");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.getByText("已保存").first()).toBeVisible({ timeout: 15_000 });
    await page.goto("/en/profile");
    await expect(city).toHaveValue("San Francisco");
  });

  ownTest(
    "team schedules are off by default, and a picked team's games show and can be added",
    async ({ page, account }) => {
      void account;
      await page.goto("/en/calendar?month=2027-01");
      const teamGameDays = page.getByRole("button", { name: /, \d+ team games?/ });
      await expect(page.locator("[data-day]").first()).toBeVisible();
      await expect(teamGameDays).toHaveCount(0);

      await page.getByRole("button", { name: "Team schedules" }).click();
      const sheet = page.getByRole("dialog", { name: "Show team schedules" });
      await sheet.getByText("Celtics", { exact: true }).click();
      await expect(sheet.getByRole("checkbox", { name: "Celtics" })).toBeChecked();
      await sheet.getByRole("button", { name: "Done" }).click();
      // Every Celtics game of the month, kept after a reload once the background save is in.
      await expect(async () => {
        await page.reload();
        await expect(teamGameDays.first()).toBeVisible({ timeout: 2_000 });
      }).toPass();
      expect(await teamGameDays.count()).toBeGreaterThan(8);
      // On a day she is at home (a trip day offers nothing to add).
      await teamGameDays.and(page.locator(":not([data-away])")).first().click();
      await expect(page.getByRole("button", { name: "Add to my games" })).toBeVisible();
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: /^Team schedules/ }).click();
      await sheet.getByRole("button", { name: "Clear all" }).click();
      await expect(async () => {
        await page.reload();
        await expect(page.locator("[data-day]").first()).toBeVisible();
        await expect(teamGameDays).toHaveCount(0, { timeout: 1_000 });
      }).toPass();
    },
  );

  ownTest("Chinese and US holidays show by default and each can be hidden", async ({ page, account }) => {
    void account;
    await page.goto("/zh/calendar?month=2027-02");
    const cn = page.getByRole("checkbox", { name: "中国节假日" });
    // The day's details (the grid cells are buttons, the details' rows list items).
    const agenda = page.getByRole("main").getByRole("dialog").getByRole("listitem");
    await expect(cn).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "美国节假日" })).toBeChecked();
    await page.getByRole("button", { name: /2027年2月6日.*春节/ }).click();
    await expect(agenda.getByText("春节", { exact: true })).toBeVisible();

    // Hidden at once; the setting saves in the background, and is kept after a reload once it is in.
    await cn.uncheck();
    await page.getByRole("button", { name: /2027年2月6日/ }).click();
    await expect(page.getByRole("dialog", { name: "2月6日星期六" })).toBeVisible();
    await expect(agenda.getByText("春节", { exact: true })).toHaveCount(0);
    await expect(async () => {
      await page.reload();
      await expect(page.getByRole("checkbox", { name: "中国节假日" })).not.toBeChecked({ timeout: 1_000 });
    }).toPass();
    await expect(page.getByRole("button", { name: /2027年2月15日.*总统日/ })).toBeVisible();

    await page.getByRole("checkbox", { name: "中国节假日" }).check();
    await page.getByRole("button", { name: /2027年2月6日/ }).click();
    await expect(agenda.getByText("春节", { exact: true })).toBeVisible();
  });

  // A phone, for the touch checks, in the desktop project's browser.
  const phoneDevice = { ...devices["iPhone 15"], defaultBrowserType: undefined };

  /** The `YYYY-MM-DD` this many days from today, on this machine's clock (the browser's time zone too). */
  const dayFromToday = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return new Intl.DateTimeFormat("en-CA").format(d);
  };
  /** WCAG contrast of two `rgb(...)` colors. */
  const contrast = (a: string, b: string) => {
    const lum = (c: string) => {
      const [r, g, bl] = c
        .match(/\d+(\.\d+)?/g)!
        .slice(0, 3)
        .map((v) => {
          const x = Number(v) / 255;
          return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
        });
      return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    };
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  /**
   * Every game tile's words (scores, clock, Home/Away tag) keep clear of its logos, the logos of each other, and
   * all of it stays inside the tile. Returns what doesn't, as "day: what".
   */
  const tileClashes = (page: Page) =>
    page.locator('[data-tile="game"]').evaluateAll((tiles) => {
      const out: string[] = [];
      const box = (el: Element) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 ? r : undefined;
      };
      const hit = (a: DOMRect, b: DOMRect) =>
        a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
      const inside = (a: DOMRect, t: DOMRect) =>
        a.left >= t.left - 0.5 && a.right <= t.right + 0.5 && a.top >= t.top - 0.5 && a.bottom <= t.bottom + 0.5;
      for (const tile of tiles) {
        const day = tile.closest("[data-day]")!.getAttribute("data-day");
        const t = tile.getBoundingClientRect();
        const logos = [...tile.querySelectorAll("[data-logo]")].flatMap((l) => box(l) ?? []);
        if (logos.length !== 2) out.push(`${day}: ${logos.length} logos`);
        else if (hit(logos[0], logos[1])) out.push(`${day}: the logos overlap`);
        for (const word of tile.querySelectorAll("[data-score], [data-clock], [data-side]")) {
          const r = box(word);
          if (!r) continue;
          const text = (word as HTMLElement).innerText;
          if (logos.some((l) => hit(r, l))) out.push(`${day}: "${text}" covers a logo`);
          if (!inside(r, t)) out.push(`${day}: "${text}" runs out of its tile`);
        }
        if (logos.some((l) => !inside(l, t))) out.push(`${day}: a logo runs out of its tile`);
      }
      return out;
    });

  ownTest(
    "a game fills its day: away logo top-left, home bottom-right, the final score, nothing before tip-off",
    async ({ page, account }, testInfo) => {
      // A phone's tiles are smaller, and say "A" or "H".
      const phone = testInfo.project.name === "phone";
      const tag = phone ? /^(H|A)$/ : /^(Home|Away)$/;
      await account.setProfile({ calendar_team_ids: ["2"] });

      /** A day block of one kind, this month or up to `months` away (`step` back or forward). */
      const findBlock = async (status: string, step: number) => {
        const block = page.locator(`[data-day][data-layout="game"]:has([data-status="${status}"])`).first();
        await page.goto("/en/calendar");
        for (let i = 0; i < 4; i++) {
          await expect(page.locator("[data-day]").first()).toBeVisible();
          if (await block.count()) return block;
          const first = await page.locator("[data-day]").first().getAttribute("data-day");
          await page.getByRole("link", { name: step < 0 ? "Previous month" : "Next month" }).click();
          await expect(page.locator("[data-day]").first()).not.toHaveAttribute("data-day", first!);
        }
        return undefined;
      };

      const final = await findBlock("final", -1);
      test.skip(!final, "No finished Celtics game in the last few months (off-season)");
      const tile = final!.locator('[data-tile="game"]');
      const [away, home] = await tile.locator("img").all();
      const [a, h, box] = await Promise.all([away.boundingBox(), home.boundingBox(), tile.boundingBox()]);
      // Big, in opposite corners, inside the tile. A phone's tile is about 42px wide, and a logo shares its row
      // with the score: beside a three-digit score it is a little under 18px (the score is kept small for it).
      expect(a!.width).toBeGreaterThanOrEqual(phone ? 16 : 36);
      expect(a!.x - box!.x).toBeLessThan(10);
      expect(a!.y - box!.y).toBeLessThan(10);
      expect(box!.x + box!.width - (h!.x + h!.width)).toBeLessThan(10);
      expect(box!.y + box!.height - (h!.y + h!.height)).toBeLessThan(10);
      // The result, big, each score beside its team's logo, and which side the Celtics were on.
      await expect(tile).toHaveAttribute("data-status", "final");
      const scores = tile.locator("[data-score]");
      await expect(scores).toHaveText([/^\d{2,3}$/, /^\d{2,3}$/], { useInnerText: true });
      expect(await scores.first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(
        phone ? 10 : 18,
      );
      await expect(tile.locator("[data-side]")).toHaveText(tag, { useInnerText: true });
      // Every block in the month is the same size, whatever is on it.
      const sizes = await page
        .locator("[data-day]")
        .evaluateAll((cells) =>
          cells.map(
            (c) => `${Math.round(c.getBoundingClientRect().width)}x${Math.round(c.getBoundingClientRect().height)}`,
          ),
        );
      expect(new Set(sizes).size).toBe(1);

      const upcoming = await findBlock("pre", 1);
      test.skip(!upcoming, "No Celtics game to come in the next few months (off-season)");
      // Before tip-off: the two logos and the Home/Away tag, no time and no score.
      const next = upcoming!.locator('[data-tile="game"]');
      await expect(next.locator("[data-logo]")).toHaveCount(2);
      await expect(next.locator("[data-score]")).toHaveCount(0);
      await expect(next).toHaveText(tag, { useInnerText: true });
      await expect(next).not.toContainText(/\d/);
    },
  );

  ownTest(
    "the scores and the Home/Away tag never cover a logo, on any screen, in English and Chinese",
    async ({ page, account }, testInfo) => {
      // One sweep of screen sizes covers phones too.
      test.skip(testInfo.project.name !== "desktop", "the desktop project sweeps every width");
      // Twenty months to load.
      test.slow();
      // Two teams, so some days have two games (half tiles); this month's and next month's finals and games to come.
      await account.setProfile({ calendar_team_ids: ["2", "13"] });
      const months = [dayFromToday(0).slice(0, 7), dayFromToday(31).slice(0, 7)];
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const locale of ["en", "zh"])
          for (const month of months) {
            await page.goto(`/${locale}/calendar?month=${month}`);
            await expect(page.locator("[data-day]").first()).toBeVisible();
            expect(await tileClashes(page), `${width}px, ${locale}, ${month}`).toEqual([]);
          }
      }
    },
  );

  // In the league's own day, so there is a game not over yet whenever there are games today (see leagueDay).
  ownTest.describe("in New York", () => {
    ownTest.use({ timezoneId: LEAGUE_ZONE });

    ownTest(
      "a game on now shows its live score and the quarter and clock, checked again while it's on",
      async ({ page, context, baseURL, account }) => {
        await leagueDay(context, baseURL!);
        // Today's real games, turned live, as the scoreboard's next check returns.
        const { rows } = (await (await page.request.get("/api/scoreboard?locale=en")).json()) as {
          rows: { id: string; state: string; start: string; sides: { id: string; score?: number }[] }[];
        };
        const game = rows.find((r) => r.state !== "post");
        test.skip(!game, "No game still to come or on today");
        await account.setProfile({ calendar_team_ids: [game!.sides[1].id] });
        const live = rows.map((r) => ({
          ...r,
          state: "in",
          status: "Q1",
          clock: "10:49",
          sides: r.sides.map((s, j) => ({ ...s, score: 100 + j })),
        }));
        let checks = 0;
        await page.route("**/api/scoreboard?*", (route) => {
          checks++;
          return route.fulfill({ json: { rows: live } });
        });
        // Past its tip-off, so a game still listed as to come is due and the calendar checks at once.
        await page.clock.install({ time: Math.max(Date.now(), Date.parse(game!.start)) + 60_000 });
        await page.goto("/en/calendar");
        const tile = page.locator(`[data-tile="game"][data-game="${game!.id}"]`);
        await expect(tile).toBeVisible();
        await page.clock.runFor(1_000);
        await expect(tile).toHaveAttribute("data-status", "live");
        await expect(tile.locator("[data-score]").filter({ visible: true })).toHaveText(["100", "101"]);
        // A phone's tile has room for the running clock only.
        await expect(tile.locator("[data-clock]")).toHaveText(/^(Q1\s*)?10:49$/, { useInnerText: true });
        expect(await tileClashes(page)).toEqual([]);
        expect(checks).toBeGreaterThan(0);
        // Every 20 seconds while it's on.
        const before = checks;
        await page.clock.runFor(20_000);
        await expect.poll(() => checks).toBeGreaterThan(before);
      },
    );
  });

  ownTest(
    "a trip's days share one bright color through the flight home; its flights show a plane, where to and the weather",
    async ({ page, context, browser, account }, testInfo) => {
      test.skip(
        testInfo.project.name !== "desktop",
        "hover and keyboard need a mouse; touch is checked in a phone context",
      );
      // A dozen pages, in two themes, two languages and a phone.
      test.slow();
      const { admin, id: userId } = account;
      // Five days in the forecast's reach (her own account has no other trips), then a one-way trip a little later.
      const start = 2;
      const [out, middle, back, home1, home2] = [0, 1, 2, 3, 4].map((i) => dayFromToday(start + i));
      // Booked through two days after the flight home: those two are home days.
      const { data: trip } = await admin
        .from("trips")
        .insert({ user_id: userId, name: "E2E Phoenix trip", city: "Phoenix", starts_on: out, ends_on: home2 })
        .select("id")
        .single();
      await admin.from("flights").insert([
        { user_id: userId, trip_id: trip!.id, from_airport: "SFO", to_airport: "PHX", departs_at: `${out}T10:00` },
        { user_id: userId, trip_id: trip!.id, from_airport: "PHX", to_airport: "SFO", departs_at: `${back}T18:00` },
      ]);
      // The weather there comes from the stand-in (tests/e2e/mock-ai.mjs): the same fair 21° (70°F) every run.
      const standIn = !process.env.E2E_BASE_URL;

      const cell = (day: string) => page.locator(`[data-day="${day}"]`);
      const open = async (locale: string, day: string) => {
        await page.goto(`/${locale}/calendar?month=${day.slice(0, 7)}`);
        await expect(cell(day)).toBeVisible();
      };
      for (const theme of ["dark", "light"]) {
        await context.addCookies([{ name: "si-theme", value: theme, url: testInfo.project.use.baseURL! }]);
        await open("en", out);
        // Leaving: a big plane, the trip's city and, while the forecast reaches it, the weather there.
        const travel = cell(out).locator('[data-tile="travel"]');
        await expect(travel.locator("svg").first()).toBeVisible();
        await expect(travel.locator("[data-destination]")).toHaveText("Phoenix");
        if (standIn) await expect(travel.locator("[data-weather]")).toContainText(/\b(21|70)°/);
        else await expect(travel.locator("[data-weather]")).toContainText("°");
        const bg = (day: string) => cell(day).evaluate((el) => getComputedStyle(el).backgroundColor);
        const trip = await bg(out);
        // A pale warm yellow, not a blue, in both themes.
        expect(trip).toBe("rgb(255, 230, 128)");
        const sameMonth = (days: string[]) => days.filter((d) => d.startsWith(out.slice(0, 7)));
        // The days of the trip, flight or not, all in the one color, which ordinary days don't have.
        for (const day of sameMonth([middle, back])) {
          expect(await bg(day)).toBe(trip);
          await expect(cell(day)).toHaveAttribute("data-away", "true");
        }
        // The trip ends on the flight home, whatever it was booked through.
        for (const day of sameMonth([home1, home2])) await expect(cell(day)).not.toHaveAttribute("data-away");
        const ordinary = page.locator("[data-day]:not([data-work-day])").first();
        expect(await ordinary.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(trip);
        // Its words read on it (WCAG AA).
        const ink = await travel.locator("[data-destination]").evaluate((el) => getComputedStyle(el).color);
        expect(contrast(ink, trip), theme).toBeGreaterThanOrEqual(4.5);
      }
      // Coming back, the plane heads home; in Chinese, the city's Chinese name.
      await open("en", back);
      await expect(cell(back).locator("[data-destination]")).toHaveText("San Francisco");
      await open("zh", out);
      await expect(cell(out).locator("[data-destination]")).toHaveText("菲尼克斯");
      // The day's details list the flight and the trip, and still take more: an interview on the trip, say.
      const card = page.getByRole("dialog");
      const addButton = card.getByRole("button", { name: "添加", exact: true });
      await cell(out).click();
      await expect(card.getByText("SFO → PHX")).toBeVisible();
      await expect(card.getByRole("region", { name: "E2E Phoenix trip" })).toBeVisible();
      await expect(addButton).toBeVisible();
      // The same from the keyboard: focus shows the day's card.
      await page.keyboard.press("Escape");
      await cell(out).focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(card).toBeVisible();
      await expect(card.getByText("SFO → PHX")).toBeVisible();
      // And on a touch screen, where the day opens in a sheet.
      const phone = await browser.newContext({
        ...phoneDevice,
        baseURL: testInfo.project.use.baseURL,
        storageState: await context.storageState(),
      });
      try {
        const tap = await phone.newPage();
        await tap.goto(`/en/calendar?month=${out.slice(0, 7)}`);
        const sheet = tap.getByRole("dialog");
        await tap.locator(`[data-day="${out}"]`).tap();
        await expect(sheet.getByText("SFO → PHX")).toBeVisible();
        await expect(sheet.getByRole("button", { name: "Add", exact: true })).toBeVisible();
      } finally {
        await phone.close();
      }

      // A trip booked one way so far ends on its flight out: it doesn't run on over the days after it.
      const later = [10, 11, 12, 13].map((i) => dayFromToday(start + i));
      const { data: oneWay } = await admin
        .from("trips")
        .insert({ user_id: userId, name: "E2E Denver trip", city: "Denver", starts_on: later[0], ends_on: later[3] })
        .select("id")
        .single();
      await admin.from("flights").insert({
        user_id: userId,
        trip_id: oneWay!.id,
        from_airport: "SFO",
        to_airport: "DEN",
        departs_at: `${later[0]}T09:00`,
      });
      await page.goto(`/en/calendar?month=${later[0].slice(0, 7)}`);
      await expect(cell(later[0])).toHaveAttribute("data-away", "true");
      for (const day of later.slice(1).filter((d) => d.startsWith(later[0].slice(0, 7))))
        await expect(cell(day)).not.toHaveAttribute("data-away");
    },
  );

  ownTest(
    "a game she covers is framed so it stands out on the trip color and on its tile, in both themes",
    async ({ page, context, account }, testInfo) => {
      await account.setProfile({ calendar_team_ids: ["13"] });
      await page.goto("/en/calendar");
      const any = page.locator('[data-tile="game"][data-game]').first();
      await expect(any).toBeVisible();
      const gameId = (await any.getAttribute("data-game"))!;
      const saved = await account.admin
        .from("my_games")
        .insert({ user_id: account.id, game_id: gameId, team_id: "13" });
      expect(saved.error).toBeNull();
      const tile = page.locator(`[data-tile="game"][data-game="${gameId}"]`);
      for (const theme of ["dark", "light"]) {
        await context.addCookies([{ name: "si-theme", value: theme, url: testInfo.project.use.baseURL! }]);
        await page.reload();
        await expect(tile).toHaveAttribute("data-covered", "true");
        const { shadow, tileBg, cellBg } = await tile.evaluate((el) => ({
          shadow: getComputedStyle(el).boxShadow,
          tileBg: getComputedStyle(el).backgroundColor,
          cellBg: getComputedStyle(el.closest("[data-day]")!).backgroundColor,
        }));
        // Its day is a work day, in the trip color.
        expect(cellBg, theme).toBe("rgb(255, 230, 128)");
        // `rgb(...) inset 0 0 0 2px` is the frame; a 1px shadow outside it, its edge.
        const shadows = shadow.split(/,(?![^(]*\))/).map((s) => s.trim());
        const color = (s?: string) => s?.match(/rgba?\([^)]*\)/)?.[0];
        const frame = color(shadows.find((s) => s.includes("inset") && s.includes(" 2px")));
        const edge = color(shadows.find((s) => !s.includes("inset") && s.includes(" 1px")));
        expect(frame, theme).toBeTruthy();
        // Non-text contrast (WCAG 1.4.11): the frame against the tile, and the frame or its edge against the day.
        expect(contrast(frame!, tileBg), theme).toBeGreaterThanOrEqual(3);
        const visibleEdge = edge && !/rgba\([^)]*,\s*0\)$/.test(edge) ? contrast(edge, cellBg) : 0;
        expect(Math.max(contrast(frame!, cellBg), visibleEdge), theme).toBeGreaterThanOrEqual(3);
      }
    },
  );
});

test.describe("theme", () => {
  test("is dark by default, switches to light and back, and remembers the choice", async ({ page }, testInfo) => {
    const html = page.locator("html");
    await page.goto("/en");
    await expect(html).toHaveAttribute("data-theme", "dark");
    // In the top bar from tablets up; in the account menu on phones.
    const toLight =
      testInfo.project.name === "phone"
        ? async () => {
            await page.locator("summary").filter({ hasText: /^\w$/ }).first().click();
            await page.getByRole("button", { name: "Light theme" }).click();
          }
        : () => page.getByRole("button", { name: "Switch to the light theme" }).first().click();
    await toLight();
    await expect(html).toHaveAttribute("data-theme", "light");
    // Kept across pages and reloads, and set before the page paints (the server sends dark).
    await page.goto("/zh/calendar");
    await expect(html).toHaveAttribute("data-theme", "light");
    const surface = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--color-ink-950").trim(),
    );
    expect(surface).toBe("#f3f5fa");
    await page.goto("/en");
    if (testInfo.project.name === "phone") {
      await page.locator("summary").filter({ hasText: /^\w$/ }).first().click();
      await page.getByRole("button", { name: "Dark theme" }).click();
    } else {
      await page.getByRole("button", { name: "Switch to the dark theme" }).first().click();
    }
    await expect(html).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "dark");
  });
});

test.describe("privacy and terms", () => {
  test("are linked from the account menu and Profile, and open signed in", async ({ page }) => {
    await page.goto("/en");
    await page.locator("summary").filter({ hasText: /^\w$/, visible: true }).first().click();
    const menuLinks = page.getByRole("navigation", { name: "Privacy and terms" }).filter({ visible: true });
    await expect(menuLinks.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/en/terms");
    await menuLinks.getByRole("link", { name: "Privacy" }).click();
    await expect(page).toHaveURL(/\/en\/privacy$/);
    await expect(page.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeVisible();

    await page.goto("/zh/profile");
    const profileLinks = page.getByRole("main").getByRole("navigation", { name: "隐私与条款" });
    await profileLinks.getByRole("link", { name: "条款" }).click();
    await expect(page).toHaveURL(/\/zh\/terms$/);
    await expect(page.getByRole("heading", { level: 1, name: "使用条款" })).toBeVisible();
  });
});

test.describe("glossary", () => {
  test("searches terms in both languages, filters by category and shows both explanations", async ({ page }) => {
    await page.goto("/zh/glossary");
    const search = page.getByRole("searchbox", { name: "搜索术语" });
    await search.fill("pick and roll");
    await expect(page.getByRole("heading", { name: "挡拆", exact: true })).toBeVisible();
    await expect(page).toHaveURL(/q=pick/);

    await page.goto("/en/glossary");
    await page.getByRole("searchbox", { name: "Search the glossary" }).fill("挡拆");
    await expect(page.getByRole("heading", { name: "Pick-and-roll", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Clear search" }).click();

    await page.getByRole("button", { name: /^Defense/ }).click();
    await expect(page.getByRole("heading", { name: "Zone defense", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pick-and-roll", exact: true })).toHaveCount(0);

    await page.getByRole("button", { name: "EN + 中文" }).click();
    await expect(page.getByText("区域联防").first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "EN + 中文" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: /^Defense/ })).toHaveAttribute("aria-pressed", "true");
  });

  test("shows a friendly message when nothing matches", async ({ page }) => {
    await page.goto("/en/glossary?q=qqqzzz");
    await expect(page.getByText("Nothing for “qqqzzz”")).toBeVisible();
  });

  test("a term with a tactic diagram has a badge and opens an animated board that plays, pauses and steps", async ({
    page,
  }) => {
    await page.goto("/zh/glossary?cat=defense");
    const drop = page.locator("li#drop-coverage");
    await expect(drop.getByText("动画演示", { exact: true })).toBeVisible();
    await expect(page.locator("li#rim-protection").getByText("动画演示", { exact: true })).toHaveCount(0);
    await expect(page.locator("figure[data-board]")).toHaveCount(0);

    await drop.getByRole("button", { name: "看动画演示" }).click();
    await expect(drop.getByRole("button", { name: "收起动画演示" })).toHaveAttribute("aria-expanded", "true");
    const board = drop.getByRole("figure", { name: /^下沉防守：/ });
    const court = board.locator("svg[data-court]");
    await expect(court).toBeVisible();
    // It keeps the court's aspect ratio.
    const box = (await court.boundingBox())!;
    expect(box.width / box.height).toBeCloseTo(51.5 / 48.5, 1);

    const caption = board.locator("[data-caption=current]");
    const indicator = board.locator("[data-step-indicator]");
    // It plays on its own: the setup, then the next step, about every 2.6 seconds at 1x.
    await expect(indicator).toHaveText("第 1 步，共 4 步");
    await expect(indicator).toHaveText("第 2 步，共 4 步", { timeout: 6_000 });
    await expect(caption).toContainText("5 号掩护 x1");

    await board.getByRole("button", { name: "暂停" }).click();
    await expect(board.getByRole("button", { name: "播放" })).toBeVisible();
    const paused = await caption.textContent();
    await page.waitForTimeout(3_000);
    await expect(caption).toHaveText(paused!);

    await board.getByRole("button", { name: "下一步" }).click();
    await expect(caption).toContainText("x1 从掩护上方绕过");
    await expect(indicator).toHaveText("第 3 步，共 4 步");
    await board.getByRole("button", { name: "上一步" }).click();
    await board.getByRole("button", { name: "上一步" }).click();
    await expect(caption).toContainText("落位");
    // Keyboard: the arrow keys step.
    await board.focus();
    await page.keyboard.press("ArrowRight");
    await expect(indicator).toHaveText("第 2 步，共 4 步");
    // 44-pixel controls.
    for (const name of ["上一步", "播放", "下一步", "2 倍速"]) {
      const size = (await board.getByRole("button", { name, exact: true }).boundingBox())!;
      expect(Math.min(size.width, size.height), name).toBeGreaterThanOrEqual(40);
    }
    await board.getByRole("button", { name: "2 倍速" }).click();
    await expect(board.getByRole("button", { name: "2 倍速" })).toHaveAttribute("aria-pressed", "true");
    await board.getByRole("button", { name: "播放" }).click();
    await expect(indicator).toHaveText("第 3 步，共 4 步", { timeout: 4_000 });

    await drop.getByRole("button", { name: "收起动画演示" }).click();
    await expect(board).toHaveCount(0);
  });

  test("the board draws players as figures by default, or as the coaching board, and remembers the choice", async ({
    page,
  }) => {
    await page.goto("/zh/glossary?q=horns");
    const horns = page.locator("li#horns");
    await horns.getByRole("button", { name: "看动画演示" }).click();
    const board = horns.getByRole("figure", { name: /^牛角战术：/ });
    const court = board.locator("svg[data-court]");
    const style = board.getByRole("group", { name: "图示样式" });
    await expect(court).toHaveAttribute("data-style", "figures");
    await expect(style.getByRole("button", { name: "球员" })).toHaveAttribute("aria-pressed", "true");
    await expect(board.getByText(/进攻方（O）穿实心橙色球衣/)).toBeAttached();
    // Where the court sits in the board (the page may scroll to reach the toggle on a phone).
    const placement = async () => {
      const [c, f] = [(await court.boundingBox())!, (await board.boundingBox())!];
      return { x: c.x - f.x, y: c.y - f.y, width: c.width, height: c.height };
    };
    const before = await placement();

    await style.getByRole("button", { name: "战术板" }).click();
    await expect(court).toHaveAttribute("data-style", "board");
    await expect(style.getByRole("button", { name: "战术板" })).toHaveAttribute("aria-pressed", "true");
    await expect(board.getByText(/进攻方（O）为带号码的圆圈/)).toBeAttached();
    // Nothing moves when the style changes.
    expect(await placement()).toEqual(before);
    for (const name of ["球员", "战术板"]) {
      const size = (await style.getByRole("button", { name }).boundingBox())!;
      expect(size.height, name).toBeGreaterThanOrEqual(44);
    }

    // Remembered after a reload.
    await page.reload();
    const again = page.locator("li#horns");
    await again.getByRole("button", { name: "看动画演示" }).click();
    await expect(again.locator("svg[data-court]")).toHaveAttribute("data-style", "board");
    await again.getByRole("button", { name: "球员" }).click();
    await expect(again.locator("svg[data-court]")).toHaveAttribute("data-style", "figures");
  });

  test("with reduced motion the board doesn't play on its own and only steps", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/en/glossary?q=spain");
    const spain = page.locator("li#spain-pick-and-roll");
    await expect(spain.getByText("Animated", { exact: true })).toBeVisible();
    await spain.getByRole("button", { name: "Watch the play" }).click();
    const board = spain.getByRole("figure", { name: /^Spain pick-and-roll:/ });
    await expect(board.locator("svg[data-court]")).toBeVisible();
    await expect(board.getByRole("button", { name: /^(Play|Pause)$/ })).toHaveCount(0);
    const caption = board.locator("[data-caption=current]");
    await expect(caption).toContainText("Setup");
    await page.waitForTimeout(3_500);
    await expect(caption).toContainText("Setup");
    await board.getByRole("button", { name: "Next step" }).click();
    await expect(caption).toContainText("back-screens him");
    // Every step's caption is there as text, not only in the picture.
    await expect(board.getByRole("list", { name: "Steps" }).getByRole("listitem")).toHaveCount(4);
  });
});

test.describe("layout", () => {
  test("a card's title, update stamp and link share a line where they fit; else the stamp goes under the title", async ({
    page,
  }) => {
    for (const [path, card, link] of [
      ["/en/news", "Trades & signings", "All transactions"],
      ["/zh/news", "交易与签约", "全部动态"],
    ] as const) {
      await page.goto(path);
      const region = page.getByRole("region", { name: card, exact: true });
      const title = region.getByRole("heading", { level: 2, name: card });
      const stamp = region.locator("[data-freshness]");
      const all = region.getByRole("link", { name: link });
      await expect(stamp).toHaveCount(1);
      await expect(stamp).toBeVisible();
      const [t, s, a] = await Promise.all([title, stamp, all].map(async (l) => (await l.boundingBox())!));
      const middle = (b: { y: number; height: number }) => b.y + b.height / 2;
      // The link always stays on the title's line, at the right.
      expect(Math.abs(middle(a) - middle(t)), `${path}: link beside the title`).toBeLessThan(3);
      expect(a.x).toBeGreaterThan(t.x + t.width);
      const oneLine = Math.abs(middle(s) - middle(t)) < 3;
      if (oneLine) {
        // Between them, nothing overlapping.
        expect(s.x).toBeGreaterThan(t.x + t.width);
        expect(s.x + s.width).toBeLessThan(a.x);
      } else {
        // Under the title, starting where it does, and above the card's content.
        expect(s.y, `${path}: stamp under the title`).toBeGreaterThanOrEqual(t.y + t.height - 1);
        expect(Math.abs(s.x - t.x)).toBeLessThan(2);
      }
      // Its text whole, never cut off.
      expect(await stamp.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    }
  });

  test("Today doesn't move while it loads, in either language", async ({ page }) => {
    // Every shift not caused by a tap, added up (the Cumulative Layout Shift). Her day may have a game or not and
    // games may be on or not (other tests add games to this account): the first screen must hold still either way.
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number };
      w.__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[])
          if (!e.hadRecentInput) w.__cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    for (const [path, league] of [
      ["/en", "Around the league today"],
      ["/zh", "今日联盟赛况"],
    ]) {
      await page.goto(path);
      await expect(page.getByRole("region", { name: league })).toBeVisible();
      await page.waitForLoadState("networkidle");
      const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
      expect(cls, path).toBeLessThan(0.05);
    }
  });

  test("a team's games hold still when the page hydrates, so a tap as it loads lands on what she aimed at", async ({
    page,
  }) => {
    // React hydrates a streamed part when it is first tapped, if it hasn't yet: anything that changes then moves
    // the games between the finger going down and coming up, and the tap opens nothing (it did, on phones, when
    // the schedule's update stamp switched from the date to "3 min ago" and wrapped its header onto a new line).
    // So: the page as the HTML draws it, with the app's code held back, then hydrated; nothing may move.
    for (const path of ["/en/teams/13", "/zh/teams/13"]) {
      let release = () => {};
      const held = new Promise<void>((resolve) => (release = resolve));
      await page.route("**/_next/static/chunks/*.js", async (route) => {
        await held;
        await route.continue();
      });
      await page.goto(path, { waitUntil: "commit" });
      const prep = page.getByRole("link", { name: /^Pregame prep for |赛前直播稿$/ });
      await expect(prep.first()).toBeVisible();
      const stamp = prep.first().locator("xpath=ancestor::ul/..").locator("[data-freshness]");
      // The stamp already says how long ago, before any of the app's code has run (its inline script).
      await expect(stamp.locator("time")).toHaveText(/ago|just now|前|刚刚/);
      const boxes = () => prep.evaluateAll((links) => links.map((a) => JSON.stringify(a.getBoundingClientRect())));
      const before = await boxes();
      release();
      // Hydrated: React's handle is on the link.
      await expect
        .poll(() => prep.first().evaluate((a) => Object.keys(a).some((k) => k.startsWith("__reactFiber"))))
        .toBe(true);
      expect(await boxes(), path).toEqual(before);
      await page.unroute("**/_next/static/chunks/*.js");
    }
  });

  test("no page is wider than the screen or spills into the page margins", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "narrow screens are where this breaks");
    // A dozen pages, each loaded in full.
    test.setTimeout(90_000);
    for (const path of [
      "/zh",
      "/zh/calendar",
      "/zh/explore",
      "/zh/rankings",
      "/zh/records",
      "/zh/records?view=teams",
      "/zh/transactions",
      "/zh/salaries",
      "/zh/trending",
      "/zh/glossary",
      "/zh/trips",
      "/zh/social",
      "/zh/profile",
      "/zh/players/1966",
      "/zh/teams/24",
    ]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const spill = await page.evaluate(() => {
        const main = document.querySelector("main")!;
        const edge = main.getBoundingClientRect().right - parseFloat(getComputedStyle(main).paddingRight);
        return [...main.querySelectorAll("*")]
          .filter((el) => {
            // Scrolling tables, absolutely positioned decorations (clipped team logos) and what only screen
            // readers get (clipped to nothing) may extend.
            if (
              el.closest(".overflow-x-auto, .overflow-hidden, .sr-only") ||
              getComputedStyle(el).position === "absolute"
            )
              return false;
            return el.getBoundingClientRect().right > edge + 1;
          })
          .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`)
          .slice(0, 3);
      });
      expect(spill, path).toEqual([]);
    }
  });
});

test.describe("install the app", () => {
  test("on iPhone, Today explains Add to Home Screen until closed; the menu keeps the steps", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "the phone project is Safari on an iPhone");
    await page.goto("/en");
    const card = page.getByRole("complementary", { name: "Install the app" });
    await expect(card).toContainText("Tap Share, then “Add to Home Screen”.");
    await card.getByRole("button", { name: "Dismiss" }).click();
    await expect(card).toHaveCount(0);

    // Remembered: it doesn't come back.
    await page.goto("/zh");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "安装应用" })).toHaveCount(0);

    await page.getByRole("banner").locator("summary").click();
    await page.getByRole("button", { name: "安装应用" }).click();
    await expect(page.getByText("然后选择“添加到主屏幕”")).toBeVisible();
  });

  test("with Chrome's install offer, a button opens it, and the card stays away after", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "Chrome on a desktop");
    await page.goto("/en");
    const card = page.getByRole("complementary", { name: "Install the app" });
    // Not offered: nothing to show.
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(card).toHaveCount(0);

    // What Chrome sends once the site can be installed.
    await page.evaluate(() => {
      const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt: async () => void ((window as unknown as { prompted: boolean }).prompted = true),
        userChoice: Promise.resolve({ outcome: "dismissed" }),
      });
      window.dispatchEvent(offer);
    });
    await card.getByRole("button", { name: "Install" }).click();
    await expect(card).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { prompted?: boolean }).prompted)).toBe(true);

    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(card).toHaveCount(0);
  });

  test("never offers to install inside the installed app", async ({ page }) => {
    // As if opened from the home screen.
    await page.addInitScript(() => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (query) => {
        const list = real(query);
        if (query === "(display-mode: standalone)") Object.defineProperty(list, "matches", { value: true });
        return list;
      };
    });
    await page.goto("/en");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Install the app" })).toHaveCount(0);
    await page.getByLabel("e2e@example.test").filter({ visible: true }).click();
    await expect(page.getByRole("button", { name: "Install app" })).toHaveCount(0);
  });
});

test.describe("phone tab bar", () => {
  test("every page in the sidebar can be reached from the tab bar, and every tab fits", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "the tab bar is for phones");
    await page.goto("/zh");
    const bar = page.getByRole("navigation", { name: "Main" });
    // The bar the page is served with is a plain one; the one with her page highlighted streams in and replaces it,
    // and React reveals streamed parts in batches (up to 300 ms after the last), so that can be after "load".
    // Measured before, the plain bar's tabs were gone by the time their boxes were read (null, on and off in CI).
    await expect(bar.getByRole("link", { name: "今日速览" })).toHaveAttribute("aria-current", "page");
    const width = page.viewportSize()!.width;
    // Each tab is fully on screen and wide enough to tap.
    for (const link of await bar.getByRole("link").all()) {
      const box = (await link.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.width).toBeGreaterThanOrEqual(60);
    }
    // Four tabs, then More; Players & Teams and Rankings are under More.
    expect(await bar.getByRole("link").evaluateAll((links) => links.map((l) => l.getAttribute("aria-label")))).toEqual([
      "今日速览",
      "日程",
      "赛前准备",
      "赛后采访",
    ]);
    await expect(bar.getByRole("link", { name: "数据排行", exact: true })).toHaveCount(0);
    // The pages that don't have a tab of their own are one tap away, under More.
    const pages = [
      "今日速览",
      "日程",
      "赛前准备",
      "赛后采访",
      "球员与球队",
      "数据排行",
      "记录",
      "交易动态",
      "薪资",
      "热搜",
      "行程",
      "篮球术语",
      "社交",
      "后续计划",
    ];
    await bar.getByRole("button", { name: "更多" }).click();
    const sheet = page.getByRole("dialog", { name: "更多" });
    for (const name of pages) {
      const inBar = bar.getByRole("link", { name, exact: true });
      const inSheet = sheet.getByRole("link", { name, exact: true });
      await expect(inBar.or(inSheet).first()).toBeVisible();
    }
    await sheet.getByRole("link", { name: "薪资", exact: true }).click();
    await expect(page).toHaveURL(/\/zh\/salaries$/);
    await expect(sheet).toBeHidden();
    // On a page under More, More is the highlighted tab.
    await expect(bar.getByRole("button", { name: "更多" })).toHaveAttribute("data-active", "true");
  });
});

test.describe("coming next", () => {
  test("lists the features coming next, in English and Chinese", async ({ page }) => {
    await page.goto("/zh/roadmap");
    await expect(page.getByRole("heading", { level: 1, name: "后续计划" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "球员和主教练一对一专访" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "穿搭推荐" })).toBeVisible();
    await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(8);
    await page.goto("/en/roadmap");
    await expect(page.getByRole("heading", { level: 1, name: "Coming next" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Interview feedback" })).toBeVisible();
  });
});
