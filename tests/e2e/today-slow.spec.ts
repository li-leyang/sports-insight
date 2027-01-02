import { expect, test } from "@playwright/test";
import { adminClient, ensureAccount, mockAiPort, signIn } from "./auth";

/**
 * Today while the next game's milestones are slow to read: one player's career numbers take 18 seconds to come
 * from ESPN (the stand-in holds them, tests/e2e/mock-ai.mjs), and the strip needs every player's. The page still
 * comes in whole, its own sections read as always, in well under those 18 seconds; the strip says the numbers are
 * still being read, with the way to the Prep tab, and fills in by itself once they come. Each device has its own
 * account and a team no other test reads players of; a retry takes another team, since the first try leaves its
 * players' numbers in the cache.
 */
test.describe.configure({ mode: "serial", timeout: 150_000 });
test.skip(Boolean(process.env.E2E_BASE_URL), "needs the stand-ins, which only run with the local app");

const MOCK = `http://127.0.0.1:${mockAiPort}`;
const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
const TEAMS: Record<string, string[]> = { desktop: ["27", "28"], phone: ["29", "26"] };
const SLOW_MS = 18_000;

interface Event {
  id: string;
  competitions: { status: { type: { state: string } } }[];
}

test("Today comes in whole while the next game's milestones are slow, and the strip fills in once they come", async ({
  page,
  request,
}, testInfo) => {
  const device = testInfo.project.name.split(" ")[0];
  const team = TEAMS[device][Math.min(testInfo.retry, TEAMS[device].length - 1)];
  const schedule: { events: Event[] } = await (await request.get(`${ESPN}/teams/${team}/schedule`)).json();
  const next = schedule.events.find((e) => e.competitions[0].status.type.state === "pre");
  test.skip(!next, "the team has no game to come this season");
  const roster: { athletes: { id: string }[] } = await (await request.get(`${ESPN}/teams/${team}/roster`)).json();
  const slowPlayer = roster.athletes[0].id;

  const email = `e2e-today-slow-${device}@example.test`;
  const userId = await ensureAccount(email);
  const admin = adminClient();
  expect((await admin.from("my_games").delete().eq("user_id", userId)).error).toBeNull();
  expect((await admin.from("my_games").insert({ user_id: userId, game_id: next!.id, team_id: team })).error).toBeNull();
  expect((await request.put(`${MOCK}/_test/athlete-delay/${slowPlayer}`, { data: { ms: SLOW_MS } })).ok()).toBe(true);
  try {
    // Not on Today, so the first Today is the one measured.
    await signIn(page, email, "/en/profile");
    const started = Date.now();
    // Until the whole page has come in, every streamed part of it included.
    await page.goto("/en", { waitUntil: "load" });
    const took = Date.now() - started;

    await expect(page.getByRole("region", { name: "My day" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Next game" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Around the league today" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Top stories" })).toBeVisible();
    // The page didn't wait for the slow player: the strip reads its numbers from the browser.
    expect(took).toBeLessThan(SLOW_MS - 2_000);
    // After 8 seconds without them (src/features/milestones/components/today-milestones.tsx), it says so.
    const strip = page.getByRole("group", { name: "Milestones in reach" });
    await expect(strip).toContainText("Still reading the players' numbers from ESPN", { timeout: 15_000 });
    await expect(strip.getByRole("link", { name: "On Prep" })).toHaveAttribute(
      "href",
      `/en/prep?game=${next!.id}#milestones`,
    );
    // Once they come, the strip has them (or says none are in reach), with no reload.
    await expect(strip).not.toContainText("Still reading", { timeout: 60_000 });
    await expect(strip).not.toContainText("Milestones couldn't be read");
    await expect(
      strip.getByRole("link", { name: /^All \d+$/ }).or(strip.getByText("Nothing within reach")),
    ).toBeVisible();
  } finally {
    await request.delete(`${MOCK}/_test/athlete-delay/${slowPlayer}`);
  }
});
