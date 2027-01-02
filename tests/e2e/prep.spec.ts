import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { adminClient, ensureAccount, isLocalSupabase, mockAiPort, signIn } from "./auth";
import { seedBrief } from "./brief-seed";

/**
 * Pregame broadcast prep, against the stand-in model APIs (tests/e2e/mock-ai.mjs), written with the default
 * provider, Gemini, on what acts like its free tier: the form, the prep streaming in, its sections and copy
 * buttons, the saved history, the rate limit, and the shared free quota running out. Each device has its own
 * account, so its history and quota are its own; the tests in this file run in order.
 */
test.describe.configure({ mode: "serial" });
test.skip(Boolean(process.env.E2E_BASE_URL), "needs the stand-in model APIs, which only run with the local app");

let email = "";
let userId = "";
let device = "";

// The brief's stories, for the prep's recent moves (on the local Supabase, whose test writer may write them).
test.beforeAll(async () => {
  if (isLocalSupabase) await seedBrief();
});

test.beforeEach(async ({ page, context }, testInfo) => {
  device = testInfo.project.name.split(" ")[0];
  email = `e2e-prep-${device}@example.test`;
  userId = await ensureAccount(email);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page, email);
});

/** Her preps and runs, gone: a clean history and a full quota. */
async function resetPreps() {
  const admin = adminClient();
  expect((await admin.from("pregame_preps").delete().eq("user_id", userId)).error).toBeNull();
  expect((await admin.from("pregame_prep_runs").delete().eq("user_id", userId)).error).toBeNull();
  expect((await admin.from("prep_web_checks").delete().eq("user_id", userId)).error).toBeNull();
}

/** How many requests the stand-in APIs have had whose prompt contains the text. */
async function requestCount(request: APIRequestContext, contains: string): Promise<number> {
  const res = await request.get(`http://127.0.0.1:${mockAiPort}/requests`, { params: { contains, count: "1" } });
  return ((await res.json()) as { count: number }).count;
}

/** An upcoming Lakers game's page, opened from the team page's schedule. */
async function openGame(page: Page): Promise<string> {
  await page.goto("/en/teams/13");
  // One tap, as soon as the link shows: the schedule may still be hydrating, and nothing moves when it does.
  await page
    .getByRole("link", { name: /^Pregame prep for / })
    .first()
    .click();
  await expect(page).toHaveURL(/\/en\/games\/\d+$/);
  return new URL(page.url()).pathname.split("/").pop() ?? "";
}

async function clipboard(page: Page): Promise<string> {
  return page.evaluate(() => navigator.clipboard.readText());
}

test("writes a prep from the form, streams it in, saves it and copies each section", async ({ page, request }) => {
  await resetPreps();
  const gameId = await openGame(page);

  // The form is prefilled from the game: who plays, and the tip-off in the reader's time zone, named.
  await expect(page.getByText("Matchup", { exact: true })).toBeVisible();
  await expect(page.getByRole("definition").first()).toHaveText(/^.+ @ .+$/);
  await expect(page.getByRole("definition").first()).toContainText("Los Angeles Lakers");
  await expect(page.getByRole("definition").nth(1)).toHaveText(/ · \d{1,2}:\d\d [AP]M ([A-Z]{2,5}|UTC[+-][\d:]+)$/);
  await expect(page.getByText("5 of 5 left this hour · 20 today")).toBeVisible();
  // On Gemini's free tier, what she writes may be read by Google's reviewers: the form says so, with the terms.
  await expect(page.getByRole("note").filter({ hasText: "human reviewers may read it" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Gemini API terms" })).toHaveAttribute(
    "href",
    "https://aistudio.google.com/docs/terms#data-use-unpaid",
  );

  await page.getByText("1:30", { exact: true }).click();
  await page.getByText("Courtside warm-up").click();
  await page.getByText("Away beat reporter").click(); // off
  await page.getByText("Fans", { exact: true }).click(); // off
  const marker = `E2E ${device} shootaround: the starting center went through all of it`;
  await page.getByPlaceholder(/What you saw or heard/).fill(marker);
  await page.getByRole("button", { name: "Write the prep" }).click();

  // It streams in, written by Gemini without web search (the free tier has none), and says so.
  await expect(page.getByRole("status").getByText("Done")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("status").getByText("Written by Gemini Helium")).toBeVisible();
  await expect(
    page.getByRole("note").filter({ hasText: "No web search while writing on the free tier" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\?prep=[0-9a-f-]{36}$/);

  // Once saved, its facts are checked by themselves: against the site's data first, then on Google Search.
  const checkBar = page.getByRole("status", { name: "Fact check · 7" });
  await expect(checkBar).toContainText("Verified 3", { timeout: 60_000 });
  await expect(checkBar).toContainText("Unverified 2");
  await expect(checkBar).toContainText("In conflict 2");
  await expect(
    page.getByText("Checked ", { exact: false }).filter({ hasText: "on Google Search with Gemini Live 1" }),
  ).toHaveText(/^Checked .+: 2 against this site's ESPN data, 5 on Google Search with Gemini Live 1\.$/);

  const brief = page.getByRole("region", { name: "Research brief" });
  await expect(brief.getByText(marker)).toBeVisible();
  // The site's numbers win: a claim that contradicts them is corrected in the prep, and the check says so.
  await expect(brief).toContainText("核心后卫最近五场场均 27.1 分");
  await expect(brief).not.toContainText("28.6");
  // Each claim is marked where it is, with its status and number, linking to it in the check.
  await expect(brief.getByRole("link", { name: "Claim 1: Verified" })).toHaveAttribute("href", /#check-c1$/);
  await expect(brief.getByRole("link", { name: "Claim 2: In conflict" })).toBeVisible();
  await expect(brief.getByRole("link", { name: "Claim 4: Unverified" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Monologue" }).getByRole("link", { name: "Claim 7: Unverified" }),
  ).toBeVisible();
  const check = page.getByRole("region", { name: "Fact check · 7" });
  await expect(check.getByRole("heading", { name: "Against this site's data" })).toBeVisible();
  await expect(check.locator("#check-c2")).toContainText(
    "Corrected from this site's data; it said: 核心后卫最近五场场均 28.6 分",
  );
  await expect(check.locator("#check-c2").getByRole("link", { name: /^espn\.com · ESPN data as of / })).toHaveAttribute(
    "href",
    `https://www.espn.com/nba/game/_/gameId/${gameId}`,
  );
  // Google's grounded answer, line by line as given, then Google's Search Suggestions, which open Google.
  await expect(check.getByRole("heading", { name: "On Google Search" })).toBeVisible();
  await expect(check.locator("#check-c3")).toContainText("已核实：据 NBA 官网（2027年1月2日）和 ESPN 报道属实。");
  await expect(check.locator("#check-c5")).toContainText("有冲突：ESPN（2027年1月1日）的说法不同。");
  const suggestion = check.getByRole("group", { name: "Searches" }).getByRole("link", { name: "E2E 伤病报告 今晚" });
  await expect(suggestion).toHaveAttribute("href", /^https:\/\/www\.google\.com\/search\?q=E2E/);
  // A link to the site's own source reads as a source; one from nowhere is marked.
  const espn = brief.getByRole("link", { name: "ESPN", exact: true }).first();
  await expect(espn).toHaveAttribute("target", "_blank");
  await expect(espn).toHaveAttribute("href", `https://www.espn.com/nba/game/_/gameId/${gameId}`);
  await expect(espn).not.toContainText("unverified");
  await expect(brief.getByRole("link", { name: /一个没检索到的链接/ })).toContainText("unverified");
  await expect(page.getByRole("heading", { name: "Sources · 1" })).toBeVisible();

  await expect(page.getByText("1:30 版本")).toBeVisible();
  await expect(page.getByText("开场钩子 · 约 20 秒")).toBeVisible();
  await expect(page.getByRole("heading", { name: "主队跟队记者" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "中立记者" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "客队跟队记者" })).toHaveCount(0);

  // Copy gives plain text: no Markdown marks, links as "text (url)".
  await page.getByRole("button", { name: "Copy the Research brief" }).click();
  await expect(page.getByRole("button", { name: "Copy the Research brief" })).toContainText("Copied");
  const copied = await clipboard(page);
  expect(copied).toContain("伤病报告与出战状态");
  expect(copied).toContain(`ESPN (https://www.espn.com/nba/game/_/gameId/${gameId})`);
  expect(copied).not.toMatch(/\*\*|^#/m);
  await page.getByRole("button", { name: "Copy the Monologue" }).click();
  expect(await clipboard(page)).toMatch(/^开场钩子 · 约 20 秒\n今晚这场球/);
  await page.getByRole("button", { name: "Copy the Interview questions" }).click();
  // With a recent trade in the site's data, each interviewee's first question is about it.
  expect(await clipboard(page)).toMatch(/^主队跟队记者\n\n1\. How does the new trade change the rotation tonight\?/);

  // What the app sent Gemini: the template as the system prompt (for writing without the web), the choices,
  // her notes and the site's data.
  const sent = await request.get(`http://127.0.0.1:${mockAiPort}/requests`, {
    params: { contains: `<first_hand_notes>\n${marker}` },
  });
  expect(sent.ok()).toBeTruthy();
  const {
    url,
    body,
    prompt: user,
  } = (await sent.json()) as {
    url: string;
    body: { systemInstruction: { parts: { text: string }[] }; tools?: unknown };
    prompt: string;
  };
  expect(url).toContain("/models/gemini-helium:streamGenerateContent");
  const system = body.systemInstruction.parts.map((p) => p.text).join("");
  expect(system).toContain("资深篮球赛事直播制作人");
  expect(system).toContain("这次没有联网检索");
  expect(body.tools).toBeUndefined();
  expect(user).toContain("独白目标时长：1:30");
  expect(user).toContain("场边轻松预热");
  expect(user).toContain(`<first_hand_notes>\n${marker}\n</first_hand_notes>`);
  expect(user).toContain(`ESPN 比赛页：https://www.espn.com/nba/game/_/gameId/${gameId}`);
  expect(user).toMatch(/## 主队：.*洛杉矶湖人|## 客队：.*洛杉矶湖人/);
  if (isLocalSupabase) {
    // The Lakers' trade Shams broke (tests/e2e/brief-seed.ts), before ESPN lists it: labeled his, with the
    // outlets' own words, contracts and the cap lines; analyzed in the brief, and asked about.
    expect(user).toContain("## 近期交易与签约（近 14 天；ESPN 官方交易记录常滞后一两天");
    expect(user).toContain(
      "交易 · Shams Charania 报道（ESPN 首席 NBA 内幕记者首发，视为已达成，不是传闻；尚待官方确认）",
    );
    expect(user).toContain("E2E-TRADE-TEXT: the pick is top-four protected.");
    expect(user).toContain("E2E-ESPN-BODY: Utah gets Austin Reaves and a 2031 first-round pick.");
    expect(user).toMatch(/劳里·马尔卡宁（Lauri Markkanen）.*合同：本赛季 \$46,113,154/);
    expect(user).toContain("## 薪资与工资帽");
    expect(system).toContain("# 近期交易分析规则");
    await expect(brief.getByRole("heading", { name: "近期交易分析" })).toBeVisible();
    await expect(brief.getByText(/交易评级/)).toBeVisible();
    await expect(brief.getByText(/Shams Charania 报道/).first()).toBeVisible();
    await expect(page.getByText("How does the new trade change the rotation tonight? (主队跟队记者 1)")).toBeVisible();
  }

  // What the check sent: the prep and the site's data to the fastest free model, then the claims the data can't
  // settle to Gemini Live 1 with Google Search, over the Live API.
  const claimsSent = await request.get(`http://127.0.0.1:${mockAiPort}/requests`, {
    params: { contains: `<prep>` },
  });
  expect(((await claimsSent.json()) as { url: string }).url).toContain("/models/gemini-3.5-flash-lite:generateContent");
  const liveSent = await request.get(`http://127.0.0.1:${mockAiPort}/requests`, {
    params: { contains: `[c4] ${marker}` },
  });
  const live = (await liveSent.json()) as {
    api: string;
    body: { setup: { model: string; tools: unknown[] } };
    prompt: string;
  };
  expect(live.api).toBe("gemini-live");
  expect(live.body.setup.model).toBe("models/gemini-live-1");
  expect(live.body.setup.tools).toEqual([{ googleSearch: {} }]);
  expect(live.prompt).toContain("[c3] 官方伤病报告暂无新增");
  expect(live.prompt).not.toContain("主队近 10 场");

  // Saved: a reload shows the same prep, listed in the history, with the form as it was submitted.
  await page.reload();
  await expect(page.getByText(marker).first()).toBeVisible();
  await expect(page.getByRole("status", { name: "Fact check · 7" })).toContainText("Verified 3");
  await expect(page.getByText(/^\d+ of 20 web checks left today, shared by the site$/)).toBeVisible();
  // Checking it again with nothing changed asks no model: the saved check answers.
  const liveAsk = `[c4] ${marker}`;
  const asked = await requestCount(request, liveAsk);
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByRole("status", { name: "Fact check · 7" })).toContainText("Verified 3");
  await expect(page.getByRole("button", { name: "Check again" })).toBeEnabled();
  expect(await requestCount(request, liveAsk)).toBeLessThanOrEqual(asked);
  await expect(page.getByRole("heading", { name: "Earlier preps · 1" })).toBeVisible();
  await expect(page.getByLabel("Courtside warm-up")).toBeChecked();
  await expect(page.getByText("1:30 · Courtside warm-up · Gemini Helium").filter({ visible: true })).toBeVisible();
  // Nothing on the page, the history included, runs wider than the screen.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(
    0,
  );
  await expect(page.getByText("4 of 5 left this hour · 19 today")).toBeVisible();

  // Write it again with every length: five versions, each with its own copy button.
  await page.getByText("All (1-5 min)").click();
  await page.getByRole("button", { name: "Write it again" }).click();
  await expect(page.getByRole("status").getByText("Done")).toBeVisible({ timeout: 60_000 });
  for (const length of ["1:00", "2:00", "3:00", "4:00", "5:00"]) {
    await expect(page.getByRole("button", { name: `Copy the ${length} monologue` })).toBeVisible();
  }
  await expect(page.getByText("【+30 秒扩展模块】球迷氛围 · 约 30 秒").first()).toBeVisible();
  await page.getByRole("button", { name: "Copy the 3:00 monologue" }).click();
  expect(await clipboard(page)).toContain("今晚这场球");
  await expect(page.getByRole("heading", { name: "Earlier preps · 2" })).toBeVisible();

  // The earlier one opens from the history, and one can be deleted.
  const history = page.getByRole("list").filter({ has: page.getByRole("button", { name: /^Delete the prep from / }) });
  await history.filter({ visible: true }).getByRole("link").last().click();
  await expect(page.getByText("1:30 版本")).toBeVisible();
  const remove = history
    .filter({ visible: true })
    .getByRole("button", { name: /^Delete the prep from / })
    .first();
  // Mid-screen, clear of the phone's bottom tab bar (scrolling it only just into view leaves it underneath).
  await remove.evaluate((button) => button.scrollIntoView({ block: "center" }));
  await remove.click();
  await expect(page.getByRole("heading", { name: "Earlier preps · 1" })).toBeVisible();
  // Deleting gives no run back.
  await expect(page.getByText("3 of 5 left this hour · 18 today")).toBeVisible();

  // In Chinese too.
  await page.goto(`/zh/games/${gameId}`);
  await expect(page.getByRole("heading", { name: "赛前直播稿" })).toBeVisible();
  await expect(page.getByText("一手补充信息").first()).toBeVisible();
  await expect(page.getByRole("note").filter({ hasText: "可能由人工审核员阅读" })).toBeVisible();
  await expect(page.getByRole("status").getByText("由 Gemini Helium 生成")).toBeVisible();
  await expect(page.getByRole("button", { name: "重新生成" })).toBeVisible();
  // The fact check in Chinese: 已核实 / 未核实 / 与资料冲突, the same Google answer and Search Suggestions.
  const zhBar = page.getByRole("status", { name: "事实核查 · 7 条" });
  await expect(zhBar).toContainText("已核实 3");
  await expect(zhBar).toContainText("未核实 2");
  await expect(zhBar).toContainText("与资料冲突 2");
  const zhCheck = page.getByRole("region", { name: "事实核查 · 7 条" });
  await expect(zhCheck.getByRole("heading", { name: "Google 搜索联网核实" })).toBeVisible();
  await expect(zhCheck.locator("#check-c2")).toContainText("已按本站数据更正，原文：");
  await expect(zhCheck.getByRole("group", { name: "搜索" }).getByRole("link", { name: "E2E 首发阵容" })).toBeVisible();
});

test("when Google turns the web check away, the prep says it wasn't checked on the web", async ({ page, request }) => {
  await resetPreps();
  await openGame(page);
  // The stand-in closes the Live session the way Gemini does when the free tier's grounded requests run out.
  const marker = `E2E_SEARCH_QUOTA ${device} locker room`;
  await page.getByPlaceholder(/What you saw or heard/).fill(marker);
  await page.getByRole("button", { name: "Write the prep" }).click();
  await expect(page.getByRole("status").getByText("Done")).toBeVisible({ timeout: 60_000 });
  const bar = page.getByRole("status", { name: "Fact check · 7" });
  await expect(bar).toContainText("Not checked on the web", { timeout: 60_000 });
  // What the site's data settles is still checked; the rest is marked unverified, and the page says why.
  await expect(bar).toContainText("Verified 1");
  await expect(bar).toContainText("Unverified 5");
  const check = page.getByRole("region", { name: "Fact check · 7" });
  const note = check.getByRole("note");
  await expect(note).toContainText("Google's free quota for web search has run out for now.");
  await expect(note).toContainText("Only this site's data was checked: check the rest yourself before air.");
  await expect(check.getByRole("heading", { name: "Not checked on the web" })).toBeVisible();
  await expect(check.getByRole("heading", { name: "On Google Search" })).toHaveCount(0);
  await expect(check.getByRole("group", { name: "Searches" })).toHaveCount(0);
  const liveAsk = `[c4] ${marker}`;
  expect(await requestCount(request, liveAsk)).toBeGreaterThan(0);

  // Asked again right away, it doesn't ask Google again: her last check was turned away minutes ago.
  const asked = await requestCount(request, liveAsk);
  await page.getByRole("button", { name: "Check again" }).click();
  // (The claims are listed again, from the prep as corrected, so their number may change.)
  await expect(page.getByRole("region", { name: /^Fact check · \d+$/ }).getByRole("note")).toContainText(
    /Web checks come back at .*\d{1,2}:\d\d [AP]M/,
  );
  expect(await requestCount(request, liveAsk)).toBe(asked);
  await resetPreps();
});

test("the next game on Today opens its prep", async ({ page }) => {
  const gameId = await openGame(page);
  const admin = adminClient();
  // A game she covers makes it her next game on Today.
  await admin.from("my_games").delete().eq("user_id", userId);
  expect((await admin.from("my_games").insert({ user_id: userId, game_id: gameId, team_id: "13" })).error).toBeNull();
  await page.goto("/en");
  await page.getByRole("link", { name: "Pregame broadcast prep" }).click();
  await expect(page).toHaveURL(new RegExp(`/en/games/${gameId}$`));
  await admin.from("my_games").delete().eq("user_id", userId);
});

test("stops at the hourly limit, on the page and on the server", async ({ page }) => {
  await resetPreps();
  const admin = adminClient();
  const now = Date.now();
  const runs = [50, 40, 30, 20, 10].map((m) => ({
    user_id: userId,
    started_at: new Date(now - m * 60_000).toISOString(),
  }));
  expect((await admin.from("pregame_prep_runs").insert(runs)).error).toBeNull();

  const gameId = await openGame(page);
  await expect(page.getByText("No runs left for now.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Write the prep" })).toBeDisabled();

  // The page's button is only a convenience: the server refuses too, and says when the next run frees up.
  const response = await page.request.post(`/api/games/${gameId}/prep`, {
    data: { length: "2:30", tone: "studio", interviewees: ["fans"] },
  });
  expect(response.status()).toBe(429);
  const body = (await response.json()) as { error: string; retryAt: string };
  expect(body.error).toBe("rate_limited");
  // The oldest run in the hour, 50 minutes ago, frees up in about 10 minutes.
  const wait = Date.parse(body.retryAt) - now;
  expect(wait).toBeGreaterThan(9 * 60_000);
  expect(wait).toBeLessThan(11 * 60_000);
  await resetPreps();
});

test("when the shared free quota runs out, says when to come back and doesn't count the run", async ({ page }) => {
  await resetPreps();
  await openGame(page);
  await expect(page.getByText("5 of 5 left this hour · 20 today")).toBeVisible();
  // The stand-in answers this note the way Gemini answers when the day's free quota is used up.
  await page.getByPlaceholder(/What you saw or heard/).fill(`E2E_FREE_QUOTA ${device}`);
  await page.getByRole("button", { name: "Write the prep" }).click();
  const alert = page.locator("p[role=alert]");
  // Before asking the model the server reads the game's data from ESPN, which on a cold CI runner can take as long
  // as a whole prep does in the tests above.
  await expect(alert).toContainText("The free Gemini quota, shared by everyone on this site, has run out.", {
    timeout: 60_000,
  });
  await expect(alert).toContainText(/Try again at \d{1,2}:\d\d [AP]M\. This didn't count against your runs\./);
  await expect(page.getByText("5 of 5 left this hour · 20 today")).toBeVisible();
  await expect(page).not.toHaveURL(/\?prep=/);
  // Nothing is kept: no prep, and no run on her quota.
  await page.reload();
  await expect(page.getByText("5 of 5 left this hour · 20 today")).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Earlier preps/ })).toHaveCount(0);
});

test("the server checks the form and the game", async ({ page }) => {
  const bad = await page.request.post("/api/games/401910219/prep", { data: { length: "9:00", tone: "studio" } });
  expect(bad.status()).toBe(400);
  const unknown = await page.request.post("/api/games/1/prep", {
    data: { length: "2:30", tone: "studio", interviewees: ["fans"] },
  });
  expect(unknown.status()).toBe(404);
});
