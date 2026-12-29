import { expect, type Page, test } from "@playwright/test";
import { adminClient, ensureAccount, mockClaudePort, signInPath } from "./auth";

/**
 * Pregame broadcast prep, against the stand-in Claude API (tests/e2e/mock-claude.mjs): the form, the prep
 * streaming in, its sections and copy buttons, the saved history, and the rate limit. Each device has its own
 * account, so its history and quota are its own; the tests in this file run in order.
 */
test.describe.configure({ mode: "serial" });
test.skip(Boolean(process.env.E2E_BASE_URL), "needs the stand-in Claude API, which only runs with the local app");

let email = "";
let userId = "";
let device = "";

test.beforeEach(async ({ page, context }, testInfo) => {
  device = testInfo.project.name.split(" ")[0];
  email = `e2e-prep-${device}@example.test`;
  userId = await ensureAccount(email);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(await signInPath(email, "/en"));
  await expect(page).toHaveURL(/\/en$/);
});

/** Her preps and runs, gone: a clean history and a full quota. */
async function resetPreps() {
  const admin = adminClient();
  expect((await admin.from("pregame_preps").delete().eq("user_id", userId)).error).toBeNull();
  expect((await admin.from("pregame_prep_runs").delete().eq("user_id", userId)).error).toBeNull();
}

/** An upcoming Lakers game's page, opened from the team page's schedule. */
async function openGame(page: Page): Promise<string> {
  await page.goto("/en/teams/13");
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

  await page.getByText("1:30", { exact: true }).click();
  await page.getByText("Courtside warm-up").click();
  await page.getByText("Away beat reporter").click(); // off
  await page.getByText("Fans", { exact: true }).click(); // off
  const marker = `E2E ${device} shootaround: the starting center went through all of it`;
  await page.getByPlaceholder(/What you saw or heard/).fill(marker);
  await page.getByRole("button", { name: "Write the prep" }).click();

  // It streams: the searches show while it works, then the sections.
  await expect(page.getByText("Web searches · 1")).toBeVisible();
  await expect(page.getByRole("status").getByText("Done")).toBeVisible({ timeout: 60_000 });
  await expect(page).toHaveURL(/\?prep=[0-9a-f-]{36}$/);

  const brief = page.getByRole("region", { name: "Research brief" });
  await expect(brief.getByText(marker)).toBeVisible();
  // A link the research found reads as a source; one it didn't is marked.
  await expect(brief.getByRole("link", { name: "ESPN", exact: true }).first()).toHaveAttribute("target", "_blank");
  await expect(brief.getByRole("link", { name: /一个没检索到的链接/ })).toContainText("unverified");
  await expect(page.getByRole("heading", { name: "Sources · 2" })).toBeVisible();
  await expect(page.getByRole("link", { name: /E2E injury report/ })).toBeVisible();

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
  expect(copied).toContain("ESPN (https://www.espn.com/");
  expect(copied).not.toMatch(/\*\*|^#/m);
  await page.getByRole("button", { name: "Copy the Monologue" }).click();
  expect(await clipboard(page)).toMatch(/^开场钩子 · 约 20 秒\n今晚这场球/);
  await page.getByRole("button", { name: "Copy the Interview questions" }).click();
  expect(await clipboard(page)).toMatch(/^主队跟队记者\n\n1\. What's the mood/);

  // What the app sent Claude: the template as the system prompt, the choices, her notes and the site's data,
  // with web search and fetch kept off the sites that forbid it.
  const sent = await request.get(`http://127.0.0.1:${mockClaudePort}/requests`, { params: { contains: marker } });
  expect(sent.ok()).toBeTruthy();
  const { body, headers } = (await sent.json()) as {
    body: {
      model: string;
      system: string;
      tools: { name: string; blocked_domains?: string[] }[];
      messages: { content: string }[];
      fallbacks: string;
    };
    headers: Record<string, string | null>;
  };
  expect(body.model).toBe("claude-opus-5-5");
  expect(body.fallbacks).toBe("default");
  expect(headers["anthropic-beta"]).toContain("server-side-fallback-2026-07-01");
  expect(body.system).toContain("资深篮球赛事直播制作人");
  expect(body.tools.map((t) => t.name)).toEqual(["web_search", "web_fetch"]);
  expect(body.tools[0].blocked_domains).toEqual(["stats.nba.com", "spotrac.com"]);
  const user = body.messages[0].content;
  expect(user).toContain("独白目标时长：1:30");
  expect(user).toContain("场边轻松预热");
  expect(user).toContain(`<first_hand_notes>\n${marker}\n</first_hand_notes>`);
  expect(user).toContain(`ESPN 比赛页：https://www.espn.com/nba/game/_/gameId/${gameId}`);
  expect(user).toMatch(/## 主队：.*洛杉矶湖人|## 客队：.*洛杉矶湖人/);

  // Saved: a reload shows the same prep, listed in the history, with the form as it was submitted.
  await page.reload();
  await expect(page.getByText(marker).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Earlier preps · 1" })).toBeVisible();
  await expect(page.getByLabel("Courtside warm-up")).toBeChecked();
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
  await history
    .filter({ visible: true })
    .getByRole("button", { name: /^Delete the prep from / })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: "Earlier preps · 1" })).toBeVisible();
  // Deleting gives no run back.
  await expect(page.getByText("3 of 5 left this hour · 18 today")).toBeVisible();

  // In Chinese too.
  await page.goto(`/zh/games/${gameId}`);
  await expect(page.getByRole("heading", { name: "赛前直播稿" })).toBeVisible();
  await expect(page.getByText("一手补充信息")).toBeVisible();
  await expect(page.getByRole("button", { name: "重新生成" })).toBeVisible();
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

test("the server checks the form and the game", async ({ page }) => {
  const bad = await page.request.post("/api/games/401910219/prep", { data: { length: "9:00", tone: "studio" } });
  expect(bad.status()).toBe(400);
  const unknown = await page.request.post("/api/games/1/prep", {
    data: { length: "2:30", tone: "studio", interviewees: ["fans"] },
  });
  expect(unknown.status()).toBe(404);
});
