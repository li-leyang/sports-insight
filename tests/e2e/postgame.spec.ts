import { expect, type APIRequestContext, type Page, test } from "@playwright/test";
import { adminClient, ensureAccount, mockAiPort, signInPath } from "./auth";

/**
 * Post-game interviews, against a live game the stand-in plays (tests/e2e/mock-ai.mjs stands in for ESPN's live
 * game and for Gemini): the shortlist, a checkpoint's questions written as the game reaches it, sideline notes
 * stamped with the clock, dual mode, PR's pick, the fallback, the winner only after the final, copying picked
 * questions, the interview style in Profile, the translation, and the phone layout. Each device has its own
 * account and its own real (finished) game, which the stand-in replays as if live; the tests in this file run in
 * order, each picking up where the last left the game.
 */
// Each test walks a game through several checkpoints, each a model run and a few checks of the game.
test.describe.configure({ mode: "serial", timeout: 150_000 });
test.skip(Boolean(process.env.E2E_BASE_URL), "needs the stand-ins, which only run with the local app");

const MOCK = `http://127.0.0.1:${mockAiPort}`;
const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
/** Real finished games, one per device so their scripted states never mix: GS at PHX, CLE at BOS. */
const GAMES: Record<string, string> = { phone: "401910209", desktop: "401910208" };

interface Side {
  id: string;
  abbr: string;
  /** As the page names the team: "Suns". */
  short: string;
  name: string;
  players: { id: string; name: string }[];
}

let device = "";
let userId = "";
let gameId = "";
let home: Side;
let away: Side;

async function side(
  request: APIRequestContext,
  c: { id: string; team: { abbreviation: string; name: string; displayName: string } },
): Promise<Side> {
  const roster = await (await request.get(`${ESPN}/teams/${c.id}/roster`)).json();
  return {
    id: c.id,
    abbr: c.team.abbreviation,
    short: c.team.name,
    name: c.team.displayName,
    players: (roster.athletes as { id: string; displayName: string }[])
      .slice(0, 8)
      .map((a) => ({ id: a.id, name: a.displayName })),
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

/**
 * ESPN's summary of the game at one moment: the status, the score, both box scores (the first players score the
 * most) and a scoring run for the home team.
 */
function summary(at: {
  state: "in" | "post";
  period: number;
  clock: string;
  detail: string;
  name?: string;
  home: number;
  away: number;
}) {
  const box = (s: Side, total: number) => ({
    team: { id: s.id },
    statistics: [
      {
        keys: KEYS,
        athletes: s.players.map((p, i) => {
          const pts = Math.max(0, Math.round(total * [0.3, 0.2, 0.15, 0.1, 0.08, 0.07, 0.05, 0.05][i]));
          return {
            athlete: {
              id: p.id,
              displayName: p.name,
              headshot: { href: `https://a.espncdn.com/i/headshots/nba/players/full/${p.id}.png` },
            },
            starter: i < 5,
            stats: ["30", String(pts), "8-16", "2-6", "2-2", "6", "4", "1", "1", "0", "1", "5", "2", "+4"],
          };
        }),
      },
    ],
  });
  const play = (period: number, clock: string, s: Side, points: number, h: number, a: number) => ({
    type: { text: "Jump Shot" },
    text: `${s.players[0].name} makes a shot`,
    homeScore: h,
    awayScore: a,
    period: { number: period },
    clock: { displayValue: clock },
    scoringPlay: true,
    scoreValue: points,
    shootingPlay: true,
    pointsAttempted: points,
    team: { id: s.id },
    participants: [{ athlete: { id: s.players[0].id } }],
  });
  const lead = at.home - at.away;
  return {
    header: {
      competitions: [
        {
          status: {
            displayClock: at.clock,
            period: at.period,
            type: {
              name: at.name ?? (at.state === "post" ? "STATUS_FINAL" : "STATUS_IN_PROGRESS"),
              state: at.state,
              completed: at.state === "post",
              detail: at.detail,
            },
          },
          competitors: [
            {
              id: home.id,
              homeAway: "home",
              score: String(at.home),
              ...(at.state === "post" && { winner: lead > 0 }),
              linescores: [],
              team: { abbreviation: home.abbr, displayName: home.name },
            },
            {
              id: away.id,
              homeAway: "away",
              score: String(at.away),
              ...(at.state === "post" && { winner: lead < 0 }),
              linescores: [],
              team: { abbreviation: away.abbr, displayName: away.name },
            },
          ],
        },
      ],
    },
    boxscore: { players: [box(home, at.home), box(away, at.away)] },
    plays: [
      play(1, "10:00", home, 3, 3, 0),
      play(1, "9:30", home, 3, 6, 0),
      play(1, "9:00", home, 3, 9, 0),
      play(at.period, at.clock, home, 2, at.home, at.away),
    ],
  };
}

/** Puts the game at a moment, and waits until the app's check of the game sees it (its read lasts 8 seconds). */
async function playTo(page: Page, at: Parameters<typeof summary>[0]) {
  const put = await page.request.put(`${MOCK}/_test/live/${gameId}`, { data: summary(at) });
  expect(put.ok()).toBeTruthy();
  await expect
    .poll(
      async () => {
        const res = await page.request.get(`/api/games/${gameId}/postgame`);
        const body = await res.json();
        return `${body.live?.state} ${body.live?.home.score}-${body.live?.away.score} ${body.live?.clock}`;
      },
      { timeout: 30_000, intervals: [1000, 2000] },
    )
    .toBe(`${at.state} ${at.home}-${at.away} ${at.clock}`);
}

const panel = (page: Page, s: Side) => page.getByRole("region", { name: s.short, exact: true });

async function clipboard(page: Page): Promise<string> {
  return page.evaluate(() => navigator.clipboard.readText());
}

test.beforeAll(async ({ request }, testInfo) => {
  device = testInfo.project.name.split(" ")[0];
  gameId = GAMES[device];
  const raw = await (await request.get(`${ESPN}/summary?event=${gameId}`)).json();
  const competitors = raw.header.competitions[0].competitors;
  home = await side(
    request,
    competitors.find((c: { homeAway: string }) => c.homeAway === "home"),
  );
  away = await side(
    request,
    competitors.find((c: { homeAway: string }) => c.homeAway === "away"),
  );
  userId = await ensureAccount(`e2e-postgame-${device}@example.test`);
  const admin = adminClient();
  // A clean start: no session (its shortlist, notes, runs and sets go with it) and no style.
  expect((await admin.from("postgame_sessions").delete().eq("user_id", userId)).error).toBeNull();
  expect((await admin.from("interview_styles").delete().eq("user_id", userId)).error).toBeNull();
});

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(await signInPath(`e2e-postgame-${device}@example.test`, "/en"));
  await expect(page).toHaveURL(/\/en$/);
});

test.afterAll(async ({ request }) => {
  await request.delete(`${MOCK}/_test/live/${gameId}`);
});

test("saves her interview style in Profile", async ({ page }) => {
  await page.goto("/en/profile");
  const card = page
    .getByText("Interview style", { exact: true })
    .locator("xpath=ancestor::div[contains(@class,'glass')][1]");
  await expect(card.getByText("No examples yet.")).toBeVisible();
  await card.getByLabel("Your style").fill(`E2E ${device} style: short, warm, one about teammates.`);
  await card.getByRole("button", { name: "Add" }).click();
  await card.getByLabel("Situation").fill("After a comeback win");
  await card.getByLabel("Your question").fill("What did you tell the guys in the huddle?");
  await card.getByRole("button", { name: "Add" }).click();
  await card.getByRole("button", { name: "Remove example 2" }).click();
  await card.getByRole("button", { name: "Save the style" }).click();
  await expect(card.getByText("Saved")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Your style")).toHaveValue(`E2E ${device} style: short, warm, one about teammates.`);
  await expect(page.getByLabel("Your question")).toHaveValue("What did you tell the guys in the huddle?");
});

test("shortlists up to 3, stamps notes with the clock, and writes a checkpoint's questions as the game reaches it", async ({
  page,
  request,
}) => {
  await playTo(page, { state: "in", period: 3, clock: "6:00", detail: "6:00 - 3rd Quarter", home: 70, away: 66 });
  // Opened from the game page.
  await page.goto(`/en/games/${gameId}`);
  await page.getByRole("link", { name: "Post-game interview" }).click();
  await expect(page).toHaveURL(new RegExp(`/en/games/${gameId}/postgame$`));
  await expect(page.getByRole("heading", { name: "Post-game interview", level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "The game now" }).getByText("Q3 6:00")).toBeVisible();
  await expect(page.getByRole("note").filter({ hasText: "Google may use what you submit" })).toBeVisible();

  // Up to 3 per team, from the roster with headshots; a fourth can't be added.
  const suns = panel(page, home);
  for (const p of home.players.slice(0, 3)) {
    await suns.getByRole("button", { name: new RegExp(`^${p.name}`) }).click();
    await expect(suns.getByRole("button", { name: new RegExp(`^${p.name}`) })).toHaveAttribute("aria-pressed", "true");
  }
  await expect(suns.getByText("Shortlist · 3/3")).toBeVisible();
  await expect(suns.getByText("3 picked: take one off to add another.")).toBeVisible();
  await expect(suns.getByRole("button", { name: new RegExp(`^${home.players[3].name}`) })).toBeDisabled();
  // The database holds the limit too, whoever writes.
  const admin = adminClient();
  const { data: session } = await admin
    .from("postgame_sessions")
    .select("id")
    .eq("user_id", userId)
    .eq("game_id", gameId)
    .single();
  const fourth = { session_id: session!.id, user_id: userId, team_id: home.id, player_id: home.players[3].id };
  expect((await admin.from("postgame_shortlist").insert({ ...fourth, slot: 4 })).error?.code).toBe("23514");
  expect((await admin.from("postgame_shortlist").insert({ ...fourth, slot: 1 })).error?.code).toBe("23505");
  await suns.getByRole("button", { name: "Done" }).click();

  // A sideline note, saved with Enter and stamped with the game's clock and score.
  const marker = `E2E ${device} bench on its feet after the and-one`;
  const notes = page.getByPlaceholder("What you see courtside: bench, body language, a huddle…");
  await notes.fill(marker);
  await notes.press("Enter");
  await expect(notes).toHaveValue("");
  await expect(page.getByText(`Q3 6:00 · ${away.abbr} 66-70 ${home.abbr} · ${marker}`)).toBeVisible();

  // The end of the third: the checkpoint's questions are written for the leader, with her note in them.
  await playTo(page, {
    state: "in",
    period: 3,
    clock: "0.0",
    detail: "End of 3rd Quarter",
    name: "STATUS_END_PERIOD",
    home: 80,
    away: 76,
  });
  const timeline = page.getByRole("list", { name: "Checkpoints" });
  await expect(timeline.getByText("Q3 end")).toHaveAttribute("data-state", "ready", { timeout: 40_000 });
  await expect(
    suns.getByText(`${home.players[0].name}, we saw this from the sideline: ${marker}`).first(),
  ).toBeVisible();
  await expect(suns.getByRole("region", { name: "Q3 end" })).toHaveCount(4);
  // The trailing team waits: no dual mode yet.
  await expect(page.getByText("Close game: both teams.")).toHaveCount(0);

  // What the app sent: the rules and default style, her style in its slot, the game's data and her note.
  const sent = await request.get(`${MOCK}/requests`, { params: { contains: marker } });
  const { body, prompt } = await sent.json();
  expect(body.systemInstruction.parts[0].text).toContain("No X's and O's");
  expect(prompt).toContain(`<journalist_style>\n<description>\nE2E ${device} style: short, warm, one about teammates.`);
  expect(prompt).toContain("Question: What did you tell the guys in the huddle?");
  expect(prompt).toContain(`- [Q3 6:00 · ${away.abbr} 66-70 ${home.abbr}] ${marker}`);
  expect(prompt).toContain(`<box_score team="${home.abbr}" interviewing="yes">`);

  // Close late: both teams are prepared.
  await playTo(page, { state: "in", period: 4, clock: "2:40", detail: "2:40 - 4th Quarter", home: 99, away: 96 });
  await expect(page.getByText("Close game: both teams.")).toBeVisible({ timeout: 30_000 });
  await expect(timeline.getByText("Q4 3:00")).toHaveAttribute("data-state", "ready", { timeout: 40_000 });
  await expect(panel(page, away).getByRole("region", { name: "Q4 3:00" })).toHaveCount(1);
});

test("goes to the fallback, keeps only the winner after the final, refreshes PR's pick and copies the picked questions", async ({
  page,
}) => {
  await page.goto(`/en/games/${gameId}/postgame`);
  await page.getByRole("button", { name: "Sent to PR" }).click();
  await expect(page.getByText("Waiting on PR.", { exact: false })).toBeVisible();
  // PR is late: the team's fallback questions go on top.
  await page.getByRole("button", { name: "Use the fallback" }).click();
  const fallback = page.getByRole("region", { name: "Team fallback" }).first();
  await expect(fallback.getByText("Fallback questions")).toBeVisible();
  await expect(fallback.getByRole("listitem")).toHaveCount(5);

  // The final: the winner's sets only; the other team's are kept, folded.
  await playTo(page, { state: "post", period: 4, clock: "0.0", detail: "Final", home: 110, away: 107 });
  await page.reload();
  const timeline = page.getByRole("list", { name: "Checkpoints" });
  await expect(timeline.getByText("Final")).toHaveAttribute("data-state", "ready", { timeout: 40_000 });
  await expect(page.getByText("Close game: both teams.")).toHaveCount(0);
  const folded = page.getByText(new RegExp(`^${away.short}: lost, \\d+ sets? kept$`));
  await expect(folded).toBeVisible();
  await expect(panel(page, away)).toBeHidden();
  await folded.click();
  await expect(panel(page, away)).toBeVisible();

  // PR assigns one: his latest set at once, then a fresh one with the final numbers.
  const pick = home.players[1];
  const before = await page.getByRole("region", { name: "PR's pick" }).count();
  expect(before).toBe(0);
  await panel(page, home)
    .getByRole("button", { name: `PR assigned ${pick.name}` })
    .click();
  const confirmed = page.getByRole("region", { name: "PR's pick" });
  await expect(confirmed.getByRole("heading", { name: pick.name })).toBeVisible();
  await expect(confirmed.getByRole("listitem").first()).toBeVisible();
  await expect(confirmed.getByRole("region", { name: "On demand" })).toBeVisible({ timeout: 40_000 });
  await expect(confirmed.getByText("Refreshing")).toHaveCount(0);

  // She picks 3, in the order she'll ask them, and copies them.
  const questions = confirmed.getByRole("listitem");
  for (const i of [2, 0, 4]) await questions.nth(i).click();
  const bar = page.getByRole("region", { name: "Picked questions" });
  await expect(bar.getByText("3 picked")).toBeVisible();
  await bar.getByRole("button", { name: "Copy" }).click();
  await expect(bar.getByText("Copied")).toBeVisible();
  const copied = (await clipboard(page)).split("\n");
  expect(copied).toHaveLength(3);
  expect(copied[0]).toMatch(new RegExp(`^1\\. ${pick.name}, question 3 at`));
  expect(copied[1]).toMatch(/^2\. /);
  await bar.getByRole("button", { name: "Clear the picks" }).click();
  await expect(bar).toBeHidden();
});

test("translates a pasted answer paragraph by paragraph, and copies each and all", async ({ page }) => {
  await page.goto(`/en/games/${gameId}/postgame`);
  const card = page
    .getByText("Answer and translation", { exact: true })
    .locator("xpath=ancestor::div[contains(@class,'glass')][1]");
  await card
    .getByLabel("Paste the answer")
    .fill("Um, yeah, it was a big win for us, man.\n\nYou know, the bench was unreal tonight. Shout out to the fans.");
  await card.getByRole("button", { name: "Translate to Chinese" }).click();
  const result = card.getByRole("region", { name: "Translation" });
  const rows = result.getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("译文1：Um, yeah, it was a big win for us, man.");
  await expect(rows.nth(1)).toContainText("译文2：You know, the bench was unreal tonight.");
  await expect(result.getByText("Gemini Helium")).toBeVisible();
  await rows.nth(1).getByRole("button", { name: "Copy paragraph 2" }).click();
  expect(await clipboard(page)).toBe("译文2：You know, the bench was unreal tonight. Shout out to the fans.");
  await result.getByRole("button", { name: "Copy all" }).click();
  expect(await clipboard(page)).toBe(
    "译文1：Um, yeah, it was a big win for us, man.\n\n译文2：You know, the bench was unreal tonight. Shout out to the fans.",
  );
  // A translation that comes back out of step with the English is refused, not shown misaligned.
  await card.getByLabel("Paste the answer").fill("First part E2E_COUNT_MISMATCH.\n\nSecond part.");
  await card.getByRole("button", { name: "Translate to Chinese" }).click();
  await expect(card.getByRole("alert")).toHaveText(
    "The translation came back out of step with the English. Try again.",
  );
});

test("fits a phone in one hand: notes on top while scrolling, big tap targets, nothing wider than the screen", async ({
  page,
}, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("phone"), "phone layout");
  await page.goto(`/en/games/${gameId}/postgame`);
  const notes = page.getByPlaceholder("What you see courtside: bench, body language, a huddle…");
  await expect(notes).toBeVisible();
  await page.mouse.wheel(0, 2500);
  await expect(notes).toBeInViewport();
  const box = await notes.boundingBox();
  expect(box!.y).toBeLessThan(120);
  expect(box!.height).toBeGreaterThanOrEqual(44);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const question = page.getByRole("region", { name: "PR's pick" }).getByRole("listitem").first();
  expect((await question.boundingBox())!.height).toBeGreaterThanOrEqual(48);
});
