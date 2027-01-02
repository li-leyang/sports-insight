import { expect, type APIRequestContext, type Page, test } from "@playwright/test";
import { adminClient, ensureAccount, mockAiPort, signIn } from "./auth";

/**
 * Milestones and records: the Prep tab's card and Today's next-game lines for a real upcoming game, and the
 * post-game page's alerts during a scripted live game (tests/e2e/mock-ai.mjs stands in for ESPN's live game and
 * for a made-up player's career numbers, so every number is known): a round number close, then reached; a
 * career high tied, then broken; a 20-point streak kept going; each with what it is measured from. Each device
 * has its own account, its own real (finished) game and its own made-up player; the tests run in order.
 */
test.describe.configure({ mode: "serial", timeout: 150_000 });
test.skip(Boolean(process.env.E2E_BASE_URL), "needs the stand-ins, which only run with the local app");

const MOCK = `http://127.0.0.1:${mockAiPort}`;
const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
/** Real finished games no other test scripts: PHI at MIL, HOU at GS. */
const GAMES: Record<string, string> = { phone: "401910238", desktop: "401910225" };
/** Made-up ESPN ids, never a real player's. */
const PLAYERS: Record<string, string> = { phone: "990000101", desktop: "990000201" };
const NAME = "Test Veteran";

let device = "";
let userId = "";
let gameId = "";
let playerId = "";
let home = "";
let away = "";
/** As ESPN's summary names them. */
let teamOf: Record<string, { abbreviation: string; displayName: string }> = {};

const GAME_LOG_NAMES = [
  "minutes",
  "points",
  "totalRebounds",
  "assists",
  "threePointFieldGoalsMade-threePointFieldGoalsAttempted",
  "steals",
  "blocks",
];

/** A season's game log as ESPN sends it: `lines` are [points, rebounds, assists, threes made], oldest first. */
function gameLog(season: string, start: number, lines: [number, number, number, number][]) {
  const ids = lines.map((_, i) => `99${start + i}`);
  return {
    names: GAME_LOG_NAMES,
    events: Object.fromEntries(
      ids.map((id, i) => [
        id,
        {
          id,
          atVs: "vs",
          gameDate: new Date(Date.UTC(Number(season.slice(0, 4)), 10, 1) + i * 86_400_000).toISOString(),
          gameResult: "W",
          opponent: { id: "2", abbreviation: "BOS", displayName: "Boston Celtics" },
        },
      ]),
    ),
    seasonTypes: [
      {
        displayName: `${season} Regular Season`,
        categories: [
          {
            events: ids.map((eventId, i) => {
              const [pts, reb, ast, tpm] = lines[i];
              return { eventId, stats: ["34", String(pts), String(reb), String(ast), `${tpm}-8`, "1", "0"] };
            }),
          },
        ],
      },
    ],
  };
}

const row = (year: number, display: string, stats: string[]) => ({
  teamId: home,
  season: { year, displayName: display },
  stats,
});

/**
 * The made-up player: 19,988 career points before tonight (12 from 20,000), 899 games, a career high of 8 threes
 * set in his last 10 games, and 20 or more points in each of his last 80.
 */
function athlete() {
  const lastSeason = Array.from({ length: 70 }, (): [number, number, number, number] => [25, 6, 5, 3]);
  const thisSeason: [number, number, number, number][] = [
    ...Array.from({ length: 9 }, (): [number, number, number, number] => [24, 6, 5, 3]),
    [31, 6, 5, 8],
  ];
  const totalsNames = [
    "points",
    "totalRebounds",
    "assists",
    "threePointFieldGoalsMade-threePointFieldGoalsAttempted",
    "steals",
    "blocks",
  ];
  return {
    stats: {
      categories: [
        {
          name: "averages",
          names: ["gamesPlayed", "avgPoints"],
          statistics: [row(2026, "2025-26", ["70", "25.0"]), row(2027, "2026-27", ["10", "24.7"])],
          totals: ["899", "22.2"],
        },
        {
          name: "totals",
          names: totalsNames,
          statistics: [
            row(2026, "2025-26", ["1750", "420", "350", "210-560", "70", "0"]),
            row(2027, "2026-27", ["247", "60", "50", "35-80", "10", "0"]),
          ],
          totals: ["19,988", "4,995", "3,000", "1,550-4,100", "700", "300"],
        },
      ],
      teams: {},
    },
    gamelog: {
      current: gameLog("2026-27", 2000, thisSeason),
      "2026": gameLog("2025-26", 1000, lastSeason),
    },
  };
}

const KEYS = [
  "minutes",
  "points",
  "fieldGoalsMade-fieldGoalsAttempted",
  "threePointFieldGoalsMade-threePointFieldGoalsAttempted",
  "freeThrowsMade-freeThrowsAttempted",
  "rebounds",
  "assists",
  "turnovers",
  "steals",
  "blocks",
  "offensiveRebounds",
  "defensiveRebounds",
  "fouls",
  "plusMinus",
];

/** ESPN's summary at one moment, with the made-up player the only one in the home team's box score. */
function summary(at: {
  state: "in" | "post";
  period: number;
  clock: string;
  detail: string;
  pts: number;
  tpm: number;
}) {
  const score = { home: 60 + at.pts, away: 70 };
  return {
    header: {
      competitions: [
        {
          status: {
            displayClock: at.clock,
            period: at.period,
            type: {
              name: at.state === "post" ? "STATUS_FINAL" : "STATUS_IN_PROGRESS",
              state: at.state,
              completed: at.state === "post",
              detail: at.detail,
            },
          },
          competitors: [
            { id: home, homeAway: "home", score: String(score.home), linescores: [], team: teamOf[home] },
            { id: away, homeAway: "away", score: String(score.away), linescores: [], team: teamOf[away] },
          ],
        },
      ],
    },
    boxscore: {
      players: [
        {
          team: { id: home },
          statistics: [
            {
              keys: KEYS,
              athletes: [
                {
                  athlete: { id: playerId, displayName: NAME },
                  starter: true,
                  stats: [
                    "30",
                    String(at.pts),
                    "8-16",
                    `${at.tpm}-10`,
                    "2-2",
                    "4",
                    "3",
                    "1",
                    "1",
                    "0",
                    "1",
                    "3",
                    "2",
                    "+4",
                  ],
                },
              ],
            },
          ],
        },
        { team: { id: away }, statistics: [{ keys: KEYS, athletes: [] }] },
      ],
    },
    plays: [
      {
        type: { text: "End Game" },
        text: at.state === "post" ? "End of Game" : "Jump Shot",
        homeScore: score.home,
        awayScore: score.away,
        period: { number: at.period },
        clock: { displayValue: at.clock },
        scoringPlay: false,
        ...(at.state === "post" && { wallclock: new Date().toISOString() }),
      },
    ],
  };
}

/** Puts the game at a moment and waits until a check of it has the made-up player's alerts for it. */
async function playTo(page: Page, at: Parameters<typeof summary>[0], expected: string) {
  const put = await page.request.put(`${MOCK}/_test/live/${gameId}`, { data: summary(at) });
  expect(put.ok()).toBeTruthy();
  await expect
    .poll(
      async () => {
        const body = await (await page.request.get(`/api/games/${gameId}/postgame`)).json();
        return JSON.stringify(body.milestones ?? null);
      },
      { timeout: 60_000, intervals: [1000, 2000] },
    )
    .toContain(expected);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
}

const alerts = (page: Page) => page.getByRole("region", { name: "Milestone alerts" });

async function teams(request: APIRequestContext) {
  const raw = await (await request.get(`${ESPN}/summary?event=${gameId}`)).json();
  const competitors: { id: string; homeAway: string; team: { abbreviation: string; displayName: string } }[] =
    raw.header.competitions[0].competitors;
  home = competitors.find((c) => c.homeAway === "home")!.id;
  away = competitors.find((c) => c.homeAway === "away")!.id;
  teamOf = Object.fromEntries(
    competitors.map((c) => [c.id, { abbreviation: c.team.abbreviation, displayName: c.team.displayName }]),
  );
}

test.beforeAll(async ({ request }, testInfo) => {
  device = testInfo.project.name.split(" ")[0];
  gameId = GAMES[device];
  playerId = PLAYERS[device];
  await teams(request);
  userId = await ensureAccount(`e2e-milestones-${device}@example.test`);
  const admin = adminClient();
  for (const table of ["postgame_sessions", "my_games"])
    expect((await admin.from(table).delete().eq("user_id", userId)).error).toBeNull();
  const put = await request.put(`${MOCK}/_test/athlete/${playerId}`, { data: athlete() });
  expect(put.ok()).toBeTruthy();
});

test.afterAll(async ({ request }) => {
  await request.delete(`${MOCK}/_test/live/${gameId}`);
});

test("the Prep tab and Today list what is within reach in her next game, with its basis", async ({ page }) => {
  await signIn(page, `e2e-milestones-${device}@example.test`);
  // Her next game: the Lakers' next one, from the team page's schedule.
  await page.goto("/en/teams/13");
  const link = page.getByRole("link", { name: /^Pregame prep for / }).first();
  await expect(link).toBeAttached();
  const next = (await link.getAttribute("href"))!.split("/").pop()!;
  expect(
    (await adminClient().from("my_games").insert({ user_id: userId, game_id: next, team_id: "13" })).error,
  ).toBeNull();

  await page.goto("/en/prep");
  const card = page.getByRole("region", { name: "Milestones and records" });
  // Reading both rosters' careers from ESPN the first time can take a while.
  await expect(card.getByText(/^In reach: he has had at least that many in one of his last 10 games/)).toBeVisible({
    timeout: 90_000,
  });
  await expect(card.getByRole("heading", { name: /Lakers/ })).toBeVisible();
  const rows = card.getByRole("listitem");
  const count = await rows.count();
  if (count === 0) await expect(card.getByText("Nothing is within reach for either team's players")).toBeVisible();
  // Every line says how likely it is, with one short line; what it is measured from and when ESPN was read open
  // under its Basis button.
  for (let i = 0; i < Math.min(count, 4); i++) {
    const row = rows.nth(i);
    expect((await row.innerText()).replace(/\s+/g, " ")).toMatch(/Likely|Possible|Active/);
    const basis = row.getByRole("button", { name: "Basis" });
    await expect(basis).toHaveAttribute("aria-expanded", "false");
    expect(await row.innerText()).not.toMatch(/ESPN, read /);
    await basis.click();
    await expect(row.getByRole("button", { name: "Hide basis" })).toHaveAttribute("aria-expanded", "true");
    expect((await row.innerText()).replace(/\s+/g, " ")).toMatch(/ESPN, read /);
  }

  // In Chinese: teams by their Chinese names, and no English list titles, in the basis too.
  await page.goto("/zh/prep");
  const zhCard = page.getByRole("region", { name: "里程碑与纪录" });
  await expect(zhCard.getByText(/^「有机会」/)).toBeVisible({ timeout: 90_000 });
  for (const button of await zhCard.getByRole("button", { name: "依据" }).all()) await button.click();
  const zhText = await zhCard.innerText();
  expect(zhText).not.toMatch(/对阵[A-Za-z]|Wikipedia|List of|\d{4}-\d{2}-\d{2}/);

  await page.goto("/zh");
  const today = page.getByRole("group", { name: "里程碑在望" });
  await expect(today).toBeVisible();
  await expect(today.getByRole("listitem").first()).toBeVisible({ timeout: 60_000 });
  if (count > 0) {
    await today.getByRole("link", { name: /^全部 \d+ 项/ }).click();
    await expect(page).toHaveURL(new RegExp(`/zh/prep\\?game=${next}#milestones$`));
    await expect(page.getByRole("region", { name: "里程碑与纪录" })).toBeVisible();
  }
});

test("the post-game page flags milestones as the live box score reaches them", async ({ page }) => {
  await signIn(page, `e2e-milestones-${device}@example.test`, `/en/games/${gameId}/postgame`);
  await playTo(
    page,
    { state: "in", period: 2, clock: "5:00", detail: "5:00 - 2nd Quarter", pts: 8, tpm: 3 },
    '"status":"near"',
  );
  const box = alerts(page);
  // Close: 4 points from 20,000, and 12 from another 20-point game; his 900th game is reached by playing.
  await expect(box).toContainText(`${NAME} is playing career game No. 900`);
  // What is close comes after what happened, behind "Show all".
  await box.getByRole("button", { name: /^Show all/ }).click();
  const near = box.getByRole("listitem").filter({ hasText: "4 points from 20,000 points" });
  await expect(near).toBeVisible();
  // The key line is in view: where he is now; how the total is made up opens under Basis.
  await expect(near).toContainText("Now 19,996 points with tonight's 8 points");
  const made = "Career 19,988 points: 19,741 points through last season (ESPN) + 247 points in 10 games this season";
  await expect(near).not.toContainText(made, { useInnerText: true });
  await near.getByRole("button", { name: "Basis" }).click();
  await expect(near).toContainText(made, { useInnerText: true });
  await expect(box).toContainText(`${NAME} needs 12 points more tonight for 20+ points in 81 straight games`);

  await playTo(
    page,
    { state: "in", period: 4, clock: "8:00", detail: "8:00 - 4th Quarter", pts: 24, tpm: 8 },
    '"status":"tied"',
  );
  await expect(box).toContainText(`${NAME} reached 20,000 points in his career (24 points tonight)`);
  await expect(box).toContainText(`${NAME} has 8 3-pointers, tying his career high`);
  await expect(box).toContainText(`${NAME} has had 20+ points in 81 straight games, tonight included`);
  await expect(box.getByRole("listitem").first()).toContainText("Reached");

  await playTo(page, { state: "post", period: 4, clock: "0.0", detail: "Final", pts: 30, tpm: 9 }, '"status":"broken"');
  await expect(box).toContainText(`${NAME} has 9 3-pointers, a new career high (was 8 3-pointers)`);
  // A new high comes first, and says where the old one is from.
  const high = box.getByRole("listitem").first();
  await expect(high).toContainText("New high");
  // The key line says where the old one is from, against the team by its name; the rest is under Basis.
  await expect(high).toContainText("Old high: Nov 9, 2026 vs Celtics");
  await high.getByRole("button", { name: "Basis" }).click();
  await expect(high).toContainText("Regular season, from ESPN's game logs", { useInnerText: true });
  await expect(box).toContainText("From ESPN's live box score, which can still be corrected after the game.");

  await page.goto(`/zh/games/${gameId}/postgame`);
  const zh = page.getByRole("region", { name: "里程碑提醒" });
  await expect(zh).toContainText(`${NAME}本场已投进 9 记三分，刷新生涯最高（原 8 记三分）`, { timeout: 30_000 });
  await expect(zh).toContainText(`${NAME}生涯 2 万分达成（本场 30 分）`);
  await expect(zh).toContainText("原纪录：2026年11月9日对阵凯尔特人");
  await expect(zh).not.toContainText("对阵BOS");
});
