import { type APIRequestContext, expect, test } from "@playwright/test";
import { adminClient, ensureAccount, mockAiPort, signIn } from "./auth";

/**
 * Today while the next game's milestones are slow to read: one player's career numbers take 18 seconds to come
 * from ESPN (the stand-in holds them, tests/e2e/mock-ai.mjs), and the strip needs every player's. The page still
 * comes in whole, its own sections read as always, in well under those 18 seconds; the strip says the numbers are
 * still being read, with the way to the Prep tab, and fills in by itself once they come. The game is one no test
 * has read the players of yet (the stand-in says whose numbers it has passed on), since the app keeps them and a
 * delay on them would go unseen; a retry so takes another game. Each device has its own account, and its own
 * games (even ids on the desktop, odd on the phone), so the two never share one.
 */
test.describe.configure({ mode: "serial", timeout: 150_000 });
test.skip(Boolean(process.env.E2E_BASE_URL), "needs the stand-ins, which only run with the local app");

const MOCK = `http://127.0.0.1:${mockAiPort}`;
const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
/** ESPN's ids of the NBA's teams. */
const TEAMS = Array.from({ length: 30 }, (_, i) => String(i + 1));
const SLOW_MS = 18_000;

interface Event {
  id: string;
  competitions: { status: { type: { state: string } }; competitors: { team: { id: string } }[] }[];
}

/** A team's next game (with its players) whose id has this parity and none of whose players' numbers were read. */
async function unreadGame(request: APIRequestContext, parity: number) {
  for (const team of TEAMS) {
    const schedule: { events: Event[] } = await (await request.get(`${ESPN}/teams/${team}/schedule`)).json();
    const next = schedule.events.find((e) => e.competitions[0].status.type.state === "pre");
    if (!next || Number(next.id) % 2 !== parity) continue;
    const rosters = await Promise.all(
      next.competitions[0].competitors.map(
        async ({ team: { id } }) =>
          ((await (await request.get(`${ESPN}/teams/${id}/roster`)).json()) as { athletes: { id: string }[] }).athletes,
      ),
    );
    const players = rosters.flat().map((a) => a.id);
    const { read } = (await (await request.get(`${MOCK}/_test/athletes-read?ids=${players.join(",")}`)).json()) as {
      read: string[];
    };
    if (players.length && read.length === 0) {
      const mine = next.competitions[0].competitors.findIndex((c) => c.team.id === team);
      return { team, next, slowPlayer: rosters[mine][0].id };
    }
  }
}

test("Today comes in whole while the next game's milestones are slow, and the strip fills in once they come", async ({
  page,
  request,
}, testInfo) => {
  const device = testInfo.project.name.split(" ")[0];
  const game = await unreadGame(request, device === "desktop" ? 0 : 1);
  test.skip(!game, "no game to come whose players no test has read");
  const { team, next, slowPlayer } = game!;

  const email = `e2e-today-slow-${device}@example.test`;
  const userId = await ensureAccount(email);
  const admin = adminClient();
  expect((await admin.from("my_games").delete().eq("user_id", userId)).error).toBeNull();
  expect((await admin.from("my_games").insert({ user_id: userId, game_id: next.id, team_id: team })).error).toBeNull();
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
      `/en/prep?game=${next.id}#milestones`,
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
