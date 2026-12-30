import { expect, type Page, test } from "@playwright/test";
import { adminClient, ensureAccount, signInPath } from "./auth";

/**
 * The Prep tab, against the stand-in model APIs (tests/e2e/mock-ai.mjs): it is in the navigation, centers on her
 * next covered game with its prep (written right there), lists the games after it with where each prep stands,
 * falls back to the NBA schedule when she covers none, and keeps preps for finished games under Archive, read
 * only. Each device has its own account; the tests in this file run in order.
 */
test.describe.configure({ mode: "serial" });
test.skip(Boolean(process.env.E2E_BASE_URL), "needs the stand-in model APIs, which only run with the local app");

/** Raptors at Wizards, December 22, 2026: a finished game (its summary is a unit test fixture too). */
const PAST_GAME = "401910169";

let userId = "";
let device = "";

test.beforeEach(async ({ page, context }, testInfo) => {
  device = testInfo.project.name.split(" ")[0];
  const email = `e2e-prep-tab-${device}@example.test`;
  userId = await ensureAccount(email);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(await signInPath(email, "/en"));
  await expect(page).toHaveURL(/\/en$/);
});

/** No preps, no runs and no covered games: a fresh start. */
async function reset() {
  const admin = adminClient();
  for (const table of ["pregame_preps", "pregame_prep_runs", "my_games"]) {
    expect((await admin.from(table).delete().eq("user_id", userId)).error).toBeNull();
  }
}

/** The next two Lakers games, from the team page's schedule, as games she covers. */
async function coverTwoLakersGames(page: Page): Promise<[string, string]> {
  await page.goto("/en/teams/13");
  const links = page.getByRole("link", { name: /^Pregame prep for / });
  await expect(links.nth(1)).toBeAttached();
  const ids = await Promise.all([0, 1].map(async (i) => (await links.nth(i).getAttribute("href"))!.split("/").pop()!));
  const rows = ids.map((game_id) => ({ user_id: userId, game_id, team_id: "13" }));
  expect((await adminClient().from("my_games").insert(rows)).error).toBeNull();
  return ids as [string, string];
}

const noSideScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("is a tab of its own, on phones and desktops", async ({ page }, testInfo) => {
  await page.goto("/zh");
  const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
  if (testInfo.project.name.startsWith("phone")) {
    // Third in the phone tab bar, between Calendar and Post-game.
    const tabs = nav.getByRole("listitem");
    await expect(tabs).toHaveCount(5);
    await expect(tabs.nth(2).getByRole("link")).toHaveAccessibleName("赛前准备");
  }
  await nav.getByRole("link", { name: "赛前准备", exact: true }).click();
  await expect(page).toHaveURL(/\/zh\/prep$/);
  await expect(page.getByRole("heading", { level: 1, name: "赛前准备" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "赛前准备", exact: true })).toHaveAttribute("aria-current", "page");
});

test("with nothing written yet, the archive says so", async ({ page }) => {
  await reset();
  await page.goto("/en/prep/archive");
  await expect(page.getByRole("heading", { name: "No archived preps yet" })).toBeVisible();
  await page.goto("/zh/prep/archive");
  await expect(page.getByRole("heading", { name: "还没有归档的准备稿" })).toBeVisible();
});

test("centers on her next game, writes its prep right there, and lists the games after it", async ({ page }) => {
  await reset();
  const [next, after] = await coverTwoLakersGames(page);
  await page.goto("/en/prep");

  const card = page.getByRole("region", { name: "Your next game" });
  await expect(card).toContainText("Lakers");
  await expect(card).toContainText(/Beijing /);
  await expect(card).toContainText(/Starts in|Live now/);
  await expect(card.getByText("No prep", { exact: true })).toBeVisible();
  await expect(card.getByRole("link", { name: "Game page" })).toHaveAttribute("href", `/en/games/${next}`);
  // The game after it, with where its prep stands, a tap away.
  const comingUp = page.getByRole("region", { name: "Coming up" });
  const later = comingUp.getByRole("link", { name: /: No prep$/ }).first();
  await expect(later).toHaveAttribute("href", `/en/prep?game=${after}`);

  // The form is the game page's, for this game.
  await expect(page.getByRole("definition").first()).toContainText("Los Angeles Lakers");
  const marker = `E2E tab ${device}: walkthrough at noon`;
  // The real form, not the stand-in shown while her preps load (inert, so out of the accessibility tree).
  await page.getByRole("textbox", { name: /^First-hand notes/ }).fill(marker);
  await page.getByRole("button", { name: "Write the prep" }).click();
  await expect(page.getByRole("status").getByText("Done")).toBeVisible({ timeout: 60_000 });
  await expect(page).toHaveURL(/\/en\/prep\?prep=[0-9a-f-]{36}$/);
  await expect(page.getByRole("region", { name: "Research brief" }).getByText(marker)).toBeVisible();
  await page.getByRole("button", { name: "Copy the Research brief" }).click();
  await expect(page.getByRole("button", { name: "Copy the Research brief" })).toContainText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(marker);

  // Saved: the tab opens it again, and says it is ready.
  await page.goto("/en/prep");
  await expect(page.getByRole("region", { name: "Your next game" }).getByText("Ready", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Research brief" }).getByText(marker)).toBeVisible();
  await expect(page.getByRole("button", { name: "Write it again" })).toBeVisible();
  expect(await noSideScroll(page)).toBe(0);

  // The game page shows the same prep, and links back to it on the tab.
  await page.goto(`/en/games/${next}`);
  await expect(page.getByRole("region", { name: "Research brief" }).getByText(marker)).toBeVisible();
  await page.getByRole("link", { name: "Open in the Prep tab" }).click();
  await expect(page).toHaveURL(/\/en\/prep\?prep=[0-9a-f-]{36}$/);
  await expect(page.getByRole("region", { name: "Research brief" }).getByText(marker)).toBeVisible();

  // Picking the game after it centers the tab on that one, with no prep yet.
  await page
    .getByRole("region", { name: "Coming up" })
    .getByRole("link", { name: /: No prep$/ })
    .first()
    .click();
  await expect(page).toHaveURL(new RegExp(`/en/prep\\?game=${after}$`));
  const picked = page.getByRole("region", { name: "Selected game" });
  await expect(picked.getByRole("link", { name: "Game page" })).toHaveAttribute("href", `/en/games/${after}`);
  await expect(page.getByRole("button", { name: "Write the prep" })).toBeVisible();
  // And her next game is listed after it, ready.
  await expect(page.getByRole("region", { name: "Coming up" }).getByRole("link", { name: /: Ready$/ })).toHaveAttribute(
    "href",
    `/en/prep?game=${next}`,
  );

  // Today's next game card links to the tab.
  await page.goto("/en");
  await page.getByRole("link", { name: "Open the Prep tab" }).click();
  await expect(page).toHaveURL(/\/en\/prep$/);
  await expect(page.getByRole("region", { name: "Your next game" })).toBeVisible();
});

test("a finished game's prep is kept under Archive, read only, and still copies", async ({ page }) => {
  await reset();
  // Written for the game before it was played (here: from the game's own address, as the game page does).
  const response = await page.request.post(`/api/games/${PAST_GAME}/prep`, {
    data: { length: "1:00", tone: "studio", interviewees: ["analyst"], notes: `E2E archive ${device}` },
  });
  expect(response.ok()).toBeTruthy();
  const started = (await response.text()).match(/"id":"([0-9a-f-]{36})"/)?.[1];
  expect(started).toBeTruthy();

  // Not on the tab's main view: the game is over.
  await page.goto(`/en/prep?prep=${started}`);
  await expect(page).toHaveURL(new RegExp(`/en/prep/archive/${started}$`));

  await page.goto("/en/prep/archive");
  const row = page.getByRole("link", { name: /Toronto Raptors.*Washington Wizards/ });
  await expect(row).toBeVisible();
  await expect(row).toContainText("Final");
  await expect(row).toContainText("Preps · 1");
  await expect(row).toContainText(/\d{2,3}.*\d{2,3}/);
  await expect(page.getByRole("region", { name: "December 2026" })).toBeVisible();
  // Searchable by team.
  const search = page.getByRole("searchbox", { name: "Search the archive by team" });
  await search.fill("celtics");
  await expect(page.getByText("No archived preps for “celtics”.")).toBeVisible();
  await search.fill("raptors");
  await expect(row).toBeVisible();
  expect(await noSideScroll(page)).toBe(0);

  // Opens read only: the prep and its copy buttons, no form to write it again.
  await row.click();
  // The archived prep renders on the server from the stored prep and ESPN's game: with every CI worker busy, the
  // client navigation can take longer than the default 10 seconds (it flaked on PR #99).
  await expect(page).toHaveURL(new RegExp(`/en/prep/archive/${started}$`), { timeout: 30_000 });
  await expect(page.getByText("Archived · read only")).toBeVisible();
  await expect(page.getByText(`E2E archive ${device}`).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Write/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Delete/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Copy the Research brief" }).click();
  await expect(page.getByRole("button", { name: "Copy the Research brief" })).toContainText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`E2E archive ${device}`);

  // In Chinese, searchable by the Chinese name.
  await page.goto("/zh/prep/archive");
  await page.getByRole("searchbox", { name: "按球队搜索归档" }).fill("猛龙");
  await expect(page.getByRole("link", { name: /多伦多猛龙.*华盛顿奇才/ })).toContainText("已结束");
  await page.getByRole("link", { name: /多伦多猛龙.*华盛顿奇才/ }).click();
  await expect(page.getByText("已归档 · 只读")).toBeVisible();
});

test("covering no games, it centers on the NBA schedule and says how to add hers", async ({ page }) => {
  await reset();
  await page.goto("/en/prep");
  const card = page.getByRole("region", { name: "Next NBA game" });
  await expect(card).toContainText(" @ ");
  const comingUp = page.getByRole("region", { name: "Next on the NBA schedule" });
  await expect(comingUp.getByText("No games of yours yet")).toBeVisible();
  await expect(comingUp.getByRole("link", { name: "Add games" })).toHaveAttribute("href", "/en/calendar");
  await expect(page.getByRole("button", { name: "Write the prep" })).toBeVisible();
});
