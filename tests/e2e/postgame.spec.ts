import { expect, type APIRequestContext, type Page, test } from "@playwright/test";
import { adminClient, ensureAccount, mockAiPort, signIn } from "./auth";

/**
 * Post-game interviews, against a live game the stand-in plays (tests/e2e/mock-ai.mjs stands in for ESPN's live
 * game and for Gemini): the Post-game tab (on now, not started, done), ticking players on both teams without
 * writing anything, one press writing everyone's questions in one model call, the no-op guard, the 2 sets kept,
 * key moments refreshing only what she has, sideline notes stamped with the clock, changing the team and PR's
 * pick, the close-game banner, the winner after the final, copying picked questions, the translation (and the
 * day's free quota running out, the answer kept to translate later), finishing by hand and by itself 2 hours
 * after the final, both languages, and the phone layout. Each device has its own account and its own real
 * (finished) game, which the stand-in replays as if live; the tests in this file run in order, each picking up
 * where the last left the game.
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
  /** On the roster, never in the box score: he hasn't played. */
  bench: { id: string; name: string };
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
    bench: ((a: { id: string; displayName: string }) => ({ id: a.id, name: a.displayName }))(roster.athletes[8]),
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
  state: "pre" | "in" | "post";
  /** ESPN's "End Game" play's time, for a final; now when not given. */
  endedAt?: string;
  period: number;
  clock: string;
  detail: string;
  name?: string;
  home: number;
  away: number;
  /** Players left out of the box score: they haven't played. */
  benched?: string[];
}) {
  const box = (s: Side, total: number) => ({
    team: { id: s.id },
    statistics: [
      {
        keys: KEYS,
        athletes: s.players.flatMap((p, i) => {
          if (at.benched?.includes(p.id)) return [];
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
              name:
                at.name ??
                (at.state === "post" ? "STATUS_FINAL" : at.state === "pre" ? "STATUS_SCHEDULED" : "STATUS_IN_PROGRESS"),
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
    plays:
      at.state === "pre"
        ? []
        : [
            play(1, "10:00", home, 3, 3, 0),
            play(1, "9:30", home, 3, 6, 0),
            play(1, "9:00", home, 3, 9, 0),
            play(at.period, at.clock, home, 2, at.home, at.away),
            ...(at.state === "post"
              ? [
                  {
                    type: { text: "End Game" },
                    text: "End of Game",
                    homeScore: at.home,
                    awayScore: at.away,
                    period: { number: at.period },
                    clock: { displayValue: "0.0" },
                    scoringPlay: false,
                    wallclock: at.endedAt ?? new Date().toISOString(),
                  },
                ]
              : []),
          ],
  };
}

/**
 * Puts the game at a moment, waits until the app's check of the game sees it (its read lasts 8 seconds), then has
 * the open page check at once, as it does when she comes back to it. Left to its own timer (every 25 seconds) the
 * page could take up to 25 seconds to show each moment, and a test that plays a game through several moments
 * spent most of its time budget waiting on that timer (it ran out of time on and off in CI).
 */
async function playTo(page: Page, at: Parameters<typeof summary>[0]) {
  const put = await page.request.put(`${MOCK}/_test/live/${gameId}`, { data: summary(at) });
  expect(put.ok()).toBeTruthy();
  await expect
    .poll(
      async () => {
        const res = await page.request.get(`/api/games/${gameId}/postgame`);
        const body = await res.json();
        const ended = at.endedAt && Date.parse(body.live?.endedAt) === Date.parse(at.endedAt) ? " ended" : "";
        return `${body.live?.state} ${body.live?.home.score}-${body.live?.away.score} ${body.live?.clock}${ended}`;
      },
      { timeout: 30_000, intervals: [1000, 2000] },
    )
    // Before tip-off there is no clock.
    .toBe(
      `${at.state} ${at.home}-${at.away} ${at.state === "pre" ? undefined : at.clock}${at.endedAt ? " ended" : ""}`,
    );
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
}

/** A team's group of her players and its questions. */
const group = (page: Page, s: Side) => page.getByRole("region", { name: s.short, exact: true });
/** One of her players, with his questions. */
const playerCard = (page: Page, name: string) =>
  page.getByRole("region", { name: "Your players" }).getByRole("article", { name, exact: true });
/** The steps at the top: pick players, send them to PR, PR confirms, the interview. */
const stepsOf = (page: Page) => page.getByRole("region", { name: "Interview steps" });
/** 本场采访球员: PR's picks, at the top. */
const interviewOf = (page: Page) => page.getByRole("region", { name: "Interview players" });
const picker = (page: Page) => page.getByRole("region", { name: "Pick players" });
const generateButton = (page: Page) => page.getByRole("button", { name: "Write questions", exact: true });

async function sessionId(): Promise<string> {
  const { data } = await adminClient()
    .from("postgame_sessions")
    .select("id")
    .eq("user_id", userId)
    .eq("game_id", gameId)
    .single();
  return data!.id;
}

/**
 * Her session as saved: the team she interviews and PR's picks ("player:team", sorted). The page shows a change at
 * once; a test reloads only once it is saved, or the reload can drop the save.
 */
async function saved() {
  const { data } = await adminClient()
    .from("postgame_sessions")
    .select(
      "interview_team_id, confirmed_player_id, confirmed_team_id, confirmed_other_player_id, confirmed_other_team_id",
    )
    .eq("user_id", userId)
    .eq("game_id", gameId)
    .maybeSingle();
  const picks = [
    data?.confirmed_player_id && `${data.confirmed_player_id}:${data.confirmed_team_id}`,
    data?.confirmed_other_player_id && `${data.confirmed_other_player_id}:${data.confirmed_other_team_id}`,
  ];
  return { team: data?.interview_team_id, picks: picks.filter(Boolean).sort().join(",") };
}

/** The answer to the page's next request to write questions (PR's pick's, once saved). */
const generated = (page: Page) =>
  page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/postgame/generate"));

/** Her question runs for the game, oldest first. */
async function runs() {
  const { data } = await adminClient()
    .from("postgame_runs")
    .select("trigger, checkpoint, status, refunded, error")
    .eq("session_id", await sessionId())
    .eq("kind", "questions")
    .order("started_at");
  return data ?? [];
}

/** Her picked questions for the game, oldest first. */
async function picks() {
  const { data } = await adminClient()
    .from("postgame_picked_questions")
    .select("set_id, question")
    .eq("session_id", await sessionId())
    .order("picked_at");
  return data ?? [];
}

/** Every visible button and link in the page's main part is a thumb's size. */
async function bigTapTargets(page: Page) {
  // Polled: right after a checkpoint the page is still swapping in the new sets, and a half-laid-out button
  // measured mid-render isn't her page.
  await expect
    .poll(() =>
      page.locator("main").evaluate((main) =>
        [...main.querySelectorAll<HTMLElement>("button, a, input[type=checkbox] + span, select")]
          // Links inside a sentence are the exception (WCAG 2.5.8).
          .filter((el) => el.offsetParent !== null && getComputedStyle(el).display !== "inline")
          .map((el) => ({ el, box: (el.closest("label") ?? el).getBoundingClientRect() }))
          .filter(({ box }) => box.width > 0 && (box.height < 44 || box.width < 44))
          .map(
            ({ el, box }) => `${el.tagName} "${(el.textContent ?? "").trim().slice(0, 30)}" ${box.width}x${box.height}`,
          ),
      ),
    )
    .toEqual([]);
}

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
  // A clean start: no session (its shortlist, notes, runs and sets go with it), no style, no covered games.
  expect((await admin.from("postgame_sessions").delete().eq("user_id", userId)).error).toBeNull();
  expect((await admin.from("interview_styles").delete().eq("user_id", userId)).error).toBeNull();
  expect((await admin.from("my_games").delete().eq("user_id", userId)).error).toBeNull();
});

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page, `e2e-postgame-${device}@example.test`);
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

test("the Post-game tab lists her games: not started ones wait with their tip-off, one on now opens", async ({
  page,
  request,
}, testInfo) => {
  // She covers this game and the team's next one; she opened this one's interview before (the real game is
  // final in ESPN's schedule, so the tab reads it live, as the stand-in plays it).
  const schedule = await (await request.get(`${ESPN}/teams/${home.id}/schedule`)).json();
  const next = (schedule.events as { id: string; competitions: { status: { type: { state: string } } }[] }[]).find(
    (e) => e.competitions[0].status.type.state === "pre",
  )!.id;
  const admin = adminClient();
  const covered = [gameId, next].map((game_id) => ({ user_id: userId, game_id, team_id: home.id }));
  expect((await admin.from("my_games").insert(covered)).error).toBeNull();
  expect((await admin.from("postgame_sessions").insert({ user_id: userId, game_id: gameId })).error).toBeNull();

  // Before tip-off: both wait, with their tip-off; the workspace says when it opens.
  await playTo(page, { state: "pre", period: 0, clock: "0.0", detail: "Scheduled", home: 0, away: 0 });
  await page.goto("/en");
  const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
  if (testInfo.project.name.startsWith("phone")) {
    // Fourth in the phone tab bar, after Prep; Players & Teams moved under More.
    await expect(nav.getByRole("listitem").nth(3).getByRole("link")).toHaveAccessibleName("Post-game");
  }
  await nav.getByRole("link", { name: "Post-game", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/postgame$/);
  await expect(page.getByRole("heading", { level: 1, name: "Post-game" })).toBeVisible();
  await expect(page.getByText("No game is on right now. Your next one shows here at tip-off.")).toBeVisible();
  const waiting = page.getByRole("region", { name: "Not started" }).getByRole("listitem");
  await expect(waiting).toHaveCount(2);
  await expect(waiting.first()).toContainText(`${away.short} @ ${home.short}`);
  await expect(waiting.first().getByRole("link")).toHaveCount(0);
  await expect(page.getByText("Each opens at tip-off.")).toBeVisible();
  await page.goto(`/en/games/${gameId}/postgame`);
  await expect(page.getByRole("heading", { name: "The game hasn't started" })).toBeVisible();
  await expect(generateButton(page)).toHaveCount(0);

  // Tip-off: it moves to On now, and opens its workspace, still under Post-game.
  await playTo(page, { state: "in", period: 3, clock: "6:00", detail: "6:00 - 3rd Quarter", home: 70, away: 66 });
  // The page reads ESPN's live game at most every few seconds: until it sees the tip, read the tab again.
  const on = page.getByRole("region", { name: "On now" }).getByRole("listitem");
  await expect(async () => {
    await page.goto("/en/postgame");
    await expect(on).toHaveCount(1, { timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  await expect(on).toHaveCount(1);
  await expect(on.first()).toContainText(`Q3 6:00 · ${away.abbr} 66-70 ${home.abbr}`);
  await expect(page.getByRole("region", { name: "Not started" }).getByRole("listitem")).toHaveCount(1);
  await on.first().getByText("Open the interview").click();
  await expect(page).toHaveURL(new RegExp(`/en/games/${gameId}/postgame$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${away.short} @ ${home.short}`);
  await expect(page.getByText("On now", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Post-game", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("note").filter({ hasText: "Google may use what you submit" })).toBeVisible();
  // The game page still leads here too.
  await page.goto(`/en/games/${gameId}`);
  await page.getByRole("link", { name: "Post-game interview" }).click();
  await expect(page).toHaveURL(new RegExp(`/en/games/${gameId}/postgame$`));
});

test("ticks players on both teams without writing anything, then one press writes all their questions in one call", async ({
  page,
  request,
}, testInfo) => {
  await page.goto(`/en/games/${gameId}/postgame`);
  await expect(page.getByText("No players yet.", { exact: false })).toBeVisible();
  // Step 1 of 4 at hand: pick players, from the picker right under the steps, above the questions.
  const steps = stepsOf(page);
  await expect(steps.getByRole("listitem").first()).toHaveAttribute("aria-current", "step");
  await expect(steps.getByRole("button", { name: "Step 4: Interview" })).toBeDisabled();
  await expect(
    steps.getByText("Tap players who have played below, up to 3 a team. Then send them to PR."),
  ).toBeVisible();
  const top = async (l: ReturnType<Page["locator"]>) => (await l.boundingBox())?.y ?? Infinity;
  expect(await top(steps)).toBeLessThan(await top(picker(page)));
  expect(await top(picker(page))).toBeLessThan(await top(generateButton(page)));
  await expect(interviewOf(page)).toHaveCount(0);
  // Only who has played: a player on the roster but not in the box score isn't offered.
  await expect(picker(page).getByRole("button", { name: new RegExp(`^${home.bench.name}`) })).toHaveCount(0);
  await expect(picker(page).getByRole("button", { name: new RegExp(`^${home.players[7].name}`) })).toBeVisible();

  // Up to 3 a team, on either team; ticking writes nothing.
  for (const [s, p] of [
    [home, home.players[0]],
    [home, home.players[1]],
    [away, away.players[0]],
  ] as const) {
    const button = picker(page)
      .getByRole("list", { name: `${s.short} roster` })
      .getByRole("button", { name: new RegExp(`^${p.name}`) });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(playerCard(page, p.name).getByText("No questions yet.", { exact: false })).toBeVisible();
  }
  await expect(picker(page).getByText("2/3 picked")).toBeVisible();
  await expect(
    page.getByText(
      `Writes a set for each player you picked (3), and team questions for the ${home.short} and ${away.short}.`,
    ),
  ).toBeVisible();
  expect(await runs()).toEqual([]);
  // Under the picker, where her thumb is: a way back up to the next step, sending PR the list.
  await picker(page).getByRole("button", { name: "3 picked: send them to PR" }).click();
  await expect(steps.getByLabel("The list for PR")).toBeInViewport();
  await expect(steps.getByRole("listitem").nth(1)).toHaveAttribute("aria-current", "step");
  const list = `Post-game interview request, ${away.abbr} @ ${home.abbr}:\n${home.abbr}: ${home.players[0].name}, ${home.players[1].name}\n${away.abbr}: ${away.players[0].name}`;
  await expect(steps.getByLabel("The list for PR")).toHaveText(list);
  await steps.getByRole("button", { name: "Copy the list for PR" }).click();
  expect(await clipboard(page)).toBe(list);
  await expect(steps.getByRole("status")).toContainText("waiting for confirmation");
  await page.reload();
  await expect(steps.getByRole("status")).toHaveText("Sent to PR, waiting for confirmation");
  await expect(steps.getByRole("listitem").nth(2)).toHaveAttribute("aria-current", "step");
  // Sent: the picker folds to her players' names, with a tap to change them.
  await expect(picker(page).getByRole("button", { name: "Change players" })).toBeVisible();
  await expect(picker(page).getByRole("list", { name: `${home.short} roster` })).toHaveCount(0);
  await expect(picker(page).getByText(`${home.players[0].name}, ${home.players[1].name}`)).toBeVisible();

  // A sideline note, saved with Enter and stamped with the game's clock and score.
  // E2E_TEAM_VOICE: the mock's first answer has a question in the team's voice ("our defense") in every set.
  const marker = `E2E ${device} E2E_TEAM_VOICE bench on its feet after the and-one`;
  const notes = page.getByPlaceholder("What you see courtside…");
  await notes.fill(marker);
  await notes.press("Enter");
  await expect(notes).toHaveValue("");
  await expect(page.getByText(`Q3 6:00 · ${away.abbr} 66-70 ${home.abbr} · ${marker}`)).toBeVisible();

  // One press: every player on both teams and both teams' own questions, in one model call.
  await expect(page.getByText("30 left this hour (0 used)")).toBeVisible();
  await generateButton(page).click();
  const booker = playerCard(page, home.players[0].name);
  await expect(booker.getByText(`${home.players[0].name}, I saw this from the sideline: ${marker}`)).toBeVisible({
    timeout: 30_000,
  });
  await expect(booker.getByText("Q3 6:00", { exact: true })).toBeVisible();
  await expect(booker.getByText(`${away.abbr} 66-70 ${home.abbr}`, { exact: true })).toBeVisible();
  await expect(booker.getByText("Latest", { exact: true })).toBeVisible();
  // English questions, Chinese angles.
  await expect(booker.getByText("角度 2：这个时刻和比赛走势。")).toBeVisible();
  await expect(playerCard(page, away.players[0].name).getByRole("listitem")).toHaveCount(6);
  // A reporter never says "our": those sets were asked for again (in the same run) and came back clean.
  await expect(page.getByText(/our defense/)).toHaveCount(0);
  await expect(booker.getByText(`${home.players[0].name}, question 2 at`, { exact: false })).toBeVisible();
  // The reporter's own "we saw" is kept: it's the people asking, not the team.
  await expect(booker.getByText(`We saw ${home.players[0].name} attack the rim at`, { exact: false })).toBeVisible();
  for (const s of [home, away]) await expect(group(page, s).getByText("Team questions")).toBeVisible();
  await expect(group(page, away).getByRole("listitem")).toHaveCount(6 + 5);
  await expect(page.getByText("29 left this hour (1 used)")).toBeVisible();
  expect(await runs()).toMatchObject([{ trigger: "manual", checkpoint: "manual", status: "done" }]);
  // What the app sent: the rules and default style, her style, the data with her note, and both teams at once.
  const sent = await request.get(`${MOCK}/requests`, { params: { contains: marker } });
  const { body, prompt } = await sent.json();
  expect(body.systemInstruction.parts[0].text).toContain("No X's and O's");
  expect(body.systemInstruction.parts[0].text).toContain('Each "intent" in Simplified Chinese');
  expect(prompt).toContain(`<journalist_style>\n<description>\nE2E ${device} style: short, warm, one about teammates.`);
  expect(prompt).toContain("Question: What did you tell the guys in the huddle?");
  expect(prompt).toContain(`- [Q3 6:00 · ${away.abbr} 66-70 ${home.abbr}] ${marker}`);
  expect(body.systemInstruction.parts[0].text).toContain('Never "we", "our", "us" or "ourselves" about a team');
  // The latest request is the one asking again for the sets in the team's voice, quoting them.
  expect(prompt).toContain("Write these sets again, in full:");
  expect(prompt).toContain(`- ${home.players[0].name}, how did our defense hold on at`);
  expect(prompt).toContain(`<box_score team="${home.abbr}" preparing="yes">`);
  expect(prompt).toContain(`<box_score team="${away.abbr}" preparing="yes">`);
  expect(prompt).toContain(`- id ${away.players[0].id}: ${away.players[0].name}, ${away.abbr}`);
  expect(prompt).toContain(`<team_sets>\n- ${home.abbr}: ${home.name}\n- ${away.abbr}: ${away.name}\n</team_sets>`);

  // Pressed again at the same moment: no model call, and a quiet way to insist.
  for (const n of [2, 3]) {
    await generateButton(page).click();
    await expect(
      page.getByText("Neither the score nor the clock has changed: the questions are up to date."),
    ).toBeVisible({ timeout: 30_000 });
    expect(await runs()).toHaveLength(n - 1);
    await page.getByRole("button", { name: "Write them again anyway" }).click();
    await expect
      .poll(async () => (await runs()).filter((r) => r.status === "done").length, { timeout: 30_000 })
      .toBe(n);
  }
  // Only the 2 newest of each are kept; the one before is a tap away.
  await expect(booker.getByRole("button", { name: "See previous" })).toBeVisible({ timeout: 30_000 });
  const { data: kept } = await adminClient()
    .from("postgame_question_sets")
    .select("id")
    .eq("session_id", await sessionId())
    .eq("player_id", home.players[0].id);
  expect(kept).toHaveLength(2);
  await booker.getByRole("button", { name: "See previous" }).click();
  await expect(booker.getByText("Previous", { exact: true })).toBeVisible();
  await booker.getByRole("button", { name: "See latest" }).click();

  // The team's limit, held by the page and by the database whoever writes. Step 1 opens again at any time.
  await picker(page).getByRole("button", { name: "Change players" }).click();
  await expect(steps.getByText("Change your players below.", { exact: false })).toBeVisible();
  const third = home.players[2];
  const tick = picker(page).getByRole("button", { name: new RegExp(`^${third.name}`) });
  await tick.click();
  await expect(picker(page).getByText("3 picked on this team: remove one to pick another.")).toBeVisible();
  // Saved: the page shows the tick at once and holds the button until the server has it. A key moment writes for
  // the players saved when it comes, so the end of the third must not come before.
  await expect(tick).toBeEnabled();
  await expect(picker(page).getByRole("button", { name: new RegExp(`^${home.players[3].name}`) })).toBeDisabled();
  const admin = adminClient();
  const fourth = { session_id: await sessionId(), user_id: userId, team_id: home.id, player_id: home.players[3].id };
  expect((await admin.from("postgame_shortlist").insert({ ...fourth, slot: 4 })).error?.code).toBe("23514");
  expect((await admin.from("postgame_shortlist").insert({ ...fourth, slot: 1 })).error?.code).toBe("23505");

  // The end of the third is never close: every player she ticked on the team ahead is written for, by itself, the
  // one she just ticked too; the other team waits.
  await playTo(page, {
    state: "in",
    period: 3,
    clock: "0.0",
    detail: "End of 3rd Quarter",
    name: "STATUS_END_PERIOD",
    home: 80,
    away: 76,
  });
  await expect(booker.getByText("End of Q3", { exact: true })).toBeVisible({ timeout: 40_000 });
  await expect(playerCard(page, third.name).getByText("End of Q3", { exact: true })).toBeVisible();
  expect((await runs()).at(-1)).toMatchObject({ trigger: "checkpoint", checkpoint: "q3_end", status: "done" });
  await expect(playerCard(page, away.players[0].name).getByText("End of Q3", { exact: true })).toHaveCount(0);

  if (testInfo.project.name.startsWith("phone")) {
    await bigTapTargets(page);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
      .toBeLessThanOrEqual(0);
    // The notes stay on top while scrolling: scrolled at once (a wheel only starts a scroll, which a busy page
    // finishes later), then checked until the page has laid out where it scrolled to.
    await page.evaluate(() => window.scrollTo({ top: 2500, behavior: "instant" }));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expect(notes).toBeInViewport();
    await expect.poll(async () => (await notes.boundingBox())?.y ?? Infinity).toBeLessThan(120);
  }
});

test("changes the team and PR's pick at any time, prepares both in a close game, and locks to the winner at the final", async ({
  page,
}) => {
  await page.goto(`/en/games/${gameId}/postgame`);
  const which = page.getByRole("group", { name: "Which team" });
  await expect(page.getByText("The team ahead, unless you pick one.", { exact: false })).toBeVisible();
  await expect(which.getByRole("button", { name: home.short })).toHaveAttribute("aria-pressed", "true");
  await which.getByRole("button", { name: away.short }).click();
  await expect(which.getByRole("button", { name: away.short })).toHaveAttribute("aria-pressed", "true");
  await expect(group(page, away).getByText("Interviewing")).toBeVisible();
  await expect.poll(async () => (await saved()).team).toBe(away.id);
  await page.reload();
  await expect(which.getByRole("button", { name: away.short })).toHaveAttribute("aria-pressed", "true");

  // She ticked one more since she sent the list: send PR the new one.
  const steps = stepsOf(page);
  await expect(steps.getByText("Your list changed since you sent it: send PR the new one.")).toBeVisible();
  await steps.getByRole("button", { name: "Copy the list for PR" }).click();
  await expect(steps.getByRole("status")).toContainText("waiting for confirmation");

  // PR picks an away player: one tap. He is at the top (本场采访球员: headshot, team, score and moment), his
  // questions first and marked, and his team is the one interviewed. His questions are from before the end of Q3,
  // so they are written at once, for him alone: a run of her own, counted, with no team questions.
  const interview = interviewOf(page);
  const before = (await runs()).length;
  const first = away.players[0];
  const used = await page
    .getByText(/left this hour/)
    .first()
    .textContent();
  // The end of Q3 isn't close: one pick.
  await expect(steps.getByText("PR can pick one player on each team", { exact: false })).toHaveCount(0);
  await steps.getByRole("group", { name: away.short }).getByRole("button", { name: first.name }).click();
  await expect(interview.getByRole("article", { name: first.name })).toBeVisible();
  await expect(interview.getByText(`${away.abbr} 76-80 ${home.abbr}`)).toBeVisible();
  await expect(interview.getByText("End of Q3", { exact: true })).toBeVisible();
  await expect(interview.getByText("Questions from End of Q3")).toBeVisible({ timeout: 30_000 });
  await expect(playerCard(page, first.name).getByText("End of Q3", { exact: true })).toBeVisible();
  await expect(steps.getByRole("listitem").nth(3)).toHaveAttribute("aria-current", "step");
  await expect(playerCard(page, first.name).getByText("This interview")).toBeVisible();
  await expect(which.getByRole("button", { name: away.short })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await runs()).length).toBe(before + 1);
  expect((await runs()).at(-1)).toMatchObject({ trigger: "manual", checkpoint: "manual", status: "done" });
  await expect(page.getByText(/left this hour/).first()).not.toHaveText(used ?? "");
  const sentFor = await (
    await page.request.get(`${MOCK}/requests`, {
      params: { contains: `- id ${first.id}: ${first.name}, ${away.abbr}` },
    })
  ).json();
  expect(sentFor.prompt).toContain("Moment: the end of Q3 (the reporter asked for fresh questions).");
  expect(sentFor.prompt).not.toContain(`- id ${home.players[0].id}: `);
  expect(sentFor.prompt).toContain("<team_sets>\n(none)\n</team_sets>");
  await expect(interview.getByRole("button", { name: /PR also picked/ })).toHaveCount(0);

  // Not close: PR's new pick on the other team replaces him. The one before keeps his questions, back with his
  // team, unmarked, and the highlight moves. The new pick's questions are this moment's already (the end of Q3):
  // the same moment twice never calls the model.
  await steps.getByRole("button", { name: "Step 3: PR confirms" }).click();
  let answer = generated(page);
  await steps.getByRole("group", { name: home.short }).getByRole("button", { name: home.players[0].name }).click();
  expect(await (await answer).json()).toEqual({ current: true });
  await expect(interview.getByRole("article")).toHaveCount(1);
  await expect(interview.getByRole("article").first()).toHaveAccessibleName(home.players[0].name);
  await expect(which.getByRole("button", { name: home.short })).toHaveAttribute("aria-pressed", "true");
  await expect(playerCard(page, home.players[0].name).getByText("This interview")).toBeVisible();
  await expect(group(page, away).getByRole("article", { name: first.name })).toBeVisible();
  await expect(group(page, away).getByRole("article", { name: first.name }).getByText("This interview")).toHaveCount(0);
  await expect(group(page, away).getByRole("article", { name: first.name }).getByRole("listitem")).toHaveCount(6);
  await expect.poll(saved).toEqual({ team: home.id, picks: `${home.players[0].id}:${home.id}` });
  await page.reload();
  await expect(interview.getByRole("article")).toHaveCount(1);
  expect(await runs()).toHaveLength(before + 1);

  // Close late (the last 5 minutes of the fourth, within 10): both teams are prepared, and her players on both are
  // written for. One she ticked has sat since: he stays, marked.
  const third = home.players[2];
  await playTo(page, {
    state: "in",
    period: 4,
    clock: "2:40",
    detail: "2:40 - 4th Quarter",
    home: 99,
    away: 96,
    benched: [third.id],
  });
  await expect(page.getByText("Close game: both teams are prepared.")).toBeVisible({ timeout: 30_000 });
  await expect(playerCard(page, first.name).getByText("Q4 2:40", { exact: true })).toBeVisible({ timeout: 40_000 });
  await expect(playerCard(page, third.name).getByText("Hasn't played")).toBeVisible();
  expect((await runs()).at(-1)).toMatchObject({ trigger: "checkpoint", checkpoint: "q4_5min", status: "done" });

  // Close: PR can pick one on each team. The away one again, from the top block; his questions are this moment's.
  const pick = home.players[1];
  const runsNow = (await runs()).length;
  await interview.getByRole("button", { name: `PR also picked a ${away.short} player?` }).click();
  await expect(steps.getByText("PR can pick one player on each team", { exact: false })).toBeVisible();
  await expect(steps.getByRole("group", { name: home.short })).toHaveCount(0);
  await steps.getByRole("group", { name: away.short }).getByRole("button", { name: first.name }).click();
  await expect(interview.getByRole("article")).toHaveCount(2);
  // PR changes its mind on the home team: his place goes to the new pick, and the highlight moves.
  await interview.getByRole("button", { name: `Change the ${home.short} player` }).click();
  answer = generated(page);
  await steps.getByRole("group", { name: home.short }).getByRole("button", { name: pick.name }).click();
  expect(await (await answer).json()).toEqual({ current: true });
  await expect(interview.getByRole("article")).toHaveCount(2);
  await expect(interview.getByRole("article").first()).toHaveAccessibleName(pick.name);
  const top = page.getByRole("region", { name: "This interview" });
  await expect(top.getByRole("article").first()).toHaveAccessibleName(pick.name);
  await expect(top.getByRole("article").nth(1)).toHaveAccessibleName(first.name);
  await expect(
    group(page, home).getByRole("article", { name: home.players[0].name }).getByText("This interview"),
  ).toHaveCount(0);
  await expect
    .poll(async () => (await saved()).picks)
    .toBe([`${pick.id}:${home.id}`, `${first.id}:${away.id}`].sort().join(","));
  await page.reload();
  await expect(interview.getByRole("article")).toHaveCount(2);
  await expect(playerCard(page, pick.name).getByText("This interview")).toBeVisible();
  expect(await runs()).toHaveLength(runsNow);

  // In Chinese: the same page, in plain words.
  await page.goto(`/zh/games/${gameId}/postgame`);
  await expect(page.getByRole("heading", { name: "采访哪队" })).toBeVisible();
  await expect(page.getByRole("button", { name: "生成问题", exact: true })).toBeVisible();
  await expect(page.getByText("本小时还能生成", { exact: false })).toBeVisible();
  await expect(page.getByText("进行中", { exact: true })).toBeVisible();
  await expect(page.getByText("第4节 2:40", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("胶着：两队都在准备。")).toBeVisible();
  await expect(page.getByRole("heading", { name: "本场采访球员" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "采访步骤" }).getByRole("button", { name: "第 4 步：采访" }),
  ).toBeVisible();

  // 2 minutes left in the fourth: the next key moment.
  await playTo(page, { state: "in", period: 4, clock: "1:55", detail: "1:55 - 4th Quarter", home: 101, away: 96 });
  await expect.poll(async () => (await runs()).at(-1)?.checkpoint, { timeout: 40_000 }).toBe("q4_2min");

  // The final: interviews are with the winners, and the team can't be changed any more.
  await playTo(page, { state: "post", period: 4, clock: "0.0", detail: "Final", home: 110, away: 107 });
  await page.goto(`/en/games/${gameId}/postgame`);
  await expect(page.getByText("The game is over: you interview the winners.")).toBeVisible();
  await expect(which.getByRole("button", { name: away.short })).toBeDisabled();
  // No longer close, the two picks are kept: she can drop one.
  await expect(interview.getByText("Not close any more: tap Remove to keep just one.")).toBeVisible();
  await interview.getByRole("button", { name: `Remove PR's pick ${first.name}` }).click();
  await expect(interview.getByRole("article")).toHaveCount(1);
  await expect(interview.getByText("Not close any more", { exact: false })).toHaveCount(0);
  const pr = playerCard(page, pick.name);
  await expect(pr.getByText("Final", { exact: true })).toBeVisible({ timeout: 40_000 });

  // She picks 3 to ask; they gather in her summary, by player, with the moment and score, and are saved.
  const questions = pr.getByRole("listitem");
  for (const i of [2, 0, 4]) await questions.nth(i).click();
  const bar = page.getByRole("region", { name: "Picked questions" });
  await expect(bar.getByText("3 picked")).toBeVisible();
  await bar.getByRole("button", { name: "See the summary" }).click();
  const summary = page.getByRole("region", { name: "Interview summary" });
  await expect(summary).toBeInViewport();
  const mine = summary.getByRole("article", { name: pick.name });
  await expect(mine.getByRole("listitem")).toHaveCount(3);
  await expect(mine.getByText("PR's pick")).toBeVisible();
  await expect(mine.getByText(`Final · ${away.abbr} 107-110 ${home.abbr}`).first()).toBeVisible();
  await expect.poll(async () => (await picks()).length).toBe(3);
  await page.reload();
  await expect(mine.getByRole("listitem")).toHaveCount(3);
  await summary.getByRole("button", { name: "Copy the summary" }).click();
  const copied = (await clipboard(page)).split("\n");
  expect(copied[0]).toBe(`Interview summary · ${away.short} @ ${home.short}`);
  expect(copied[2]).toBe(`[${home.short}]`);
  expect(copied[3]).toBe(`${pick.name} (PR's pick)`);
  expect(copied[4]).toMatch(new RegExp(`^1\\. ${pick.name}, question 3 at`));
  expect(copied[5]).toMatch(/^ {3}Angle: /);
  expect(copied[6]).toBe(`   Final · ${away.abbr} 107-110 ${home.abbr}`);

  // Written again twice: the set they came from is gone (2 kept), the picks stay. (A first press writes the
  // other team's, from before the final; after it, everything is up to date, and she insists.)
  const pickedSet = (await picks())[0].set_id;
  const doneRuns = async () => (await runs()).filter((r) => r.status === "done").length;
  const runsBefore = await doneRuns();
  await generateButton(page).click();
  await expect.poll(doneRuns, { timeout: 30_000 }).toBe(runsBefore + 1);
  for (let i = 0; i < 2; i++) {
    const done = await doneRuns();
    await generateButton(page).click();
    await page.getByRole("button", { name: "Write them again anyway" }).click();
    await expect
      .poll(async () => (await runs()).filter((r) => r.status === "done").length, { timeout: 30_000 })
      .toBe(done + 1);
  }
  const { data: gone } = await adminClient().from("postgame_question_sets").select("id").eq("id", pickedSet);
  expect(gone).toEqual([]);
  await page.reload();
  await expect(mine.getByRole("listitem")).toHaveCount(3);
  await mine.getByRole("button", { name: `Remove question 1 of ${pick.name}` }).click();
  await expect(mine.getByRole("listitem")).toHaveCount(2);
  await expect.poll(async () => (await picks()).length).toBe(2);
});

test("translates a pasted answer, and keeps one the free quota turned away to translate later in one tap", async ({
  page,
}) => {
  await page.goto(`/en/games/${gameId}/postgame`);
  const card = page
    .getByText("Translate the answer", { exact: true })
    .locator("xpath=ancestor::div[contains(@class,'glass')][1]");
  await expect(card.getByText("60 translations left today (0 used)")).toBeVisible();
  const answer = card.getByLabel("The player's answer, in English");
  await answer.fill(
    "Um, yeah, it was a big win for us, man.\n\nYou know, the bench was unreal tonight. Shout out to the fans.",
  );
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
  await expect(card.getByText("59 translations left today (1 used)")).toBeVisible({ timeout: 30_000 });

  // A translation that comes back out of step with the English is refused, not shown misaligned.
  await answer.fill("First part E2E_COUNT_MISMATCH.\n\nSecond part.");
  await card.getByRole("button", { name: "Translate to Chinese" }).click();
  await expect(card.getByRole("alert")).toContainText(
    "The translation's paragraphs didn't line up with the English. Try again.",
  );

  // Every model out of today's free quota: it says when it comes back, in her time, and keeps the answer.
  await answer.fill("We just kept fighting. E2E_FREE_QUOTA");
  await card.getByRole("button", { name: "Translate to Chinese" }).click();
  await expect(card.getByRole("alert")).toContainText(
    /Today's free quota is used up\. It's back (tomorrow )?at (midnight|.*(AM|PM))/,
  );
  await expect(card.getByText("The answer is saved: press Translate once the quota is back.")).toBeVisible();
  const waiting = card.getByRole("region", { name: "Waiting to translate · 1" });
  await expect(waiting.getByText("We just kept fighting.", { exact: false })).toBeVisible();
  const admin = adminClient();
  const { data: kept } = await admin
    .from("postgame_translations")
    .select("id, status")
    .eq("session_id", await sessionId())
    .eq("status", "pending");
  expect(kept).toHaveLength(1);
  // Turned away: it didn't count.
  const { data: refunded } = await admin
    .from("postgame_runs")
    .select("refunded")
    .eq("session_id", await sessionId())
    .eq("kind", "translate")
    .order("started_at", { ascending: false })
    .limit(1)
    .single();
  expect(refunded!.refunded).toBe(true);

  // The quota is back (the stand-in answers it now): one tap translates it, and it leaves the waiting list.
  await admin.from("postgame_translations").update({ source: "We just kept fighting." }).eq("id", kept![0].id);
  await page.reload();
  await waiting.getByRole("button", { name: "Translate" }).click();
  await expect(result.getByRole("listitem").first()).toContainText("译文1：We just kept fighting.");
  await expect(waiting).toBeHidden();
  const { data: done } = await admin.from("postgame_translations").select("status").eq("id", kept![0].id).single();
  expect(done!.status).toBe("done");
});

test("says when the day's free quota comes back when no model can write the questions, and doesn't count it", async ({
  page,
}) => {
  await page.goto(`/en/games/${gameId}/postgame`);
  const notes = page.getByPlaceholder("What you see courtside…");
  await notes.fill("E2E_FREE_QUOTA quiet huddle at midcourt");
  await notes.press("Enter");
  await expect(notes).toHaveValue("");
  // Everything is up to date at the final: she insists, and every model is out.
  await generateButton(page).click();
  await page.getByRole("button", { name: "Write them again anyway" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: /Today's free quota is used up\. It's back (tomorrow )?at / }),
  ).toBeVisible({
    timeout: 30_000,
  });
  expect((await runs()).at(-1)).toMatchObject({ status: "failed", refunded: true, error: "quota_daily" });
});

test("finishes the interview by hand (to the archive, and open again), and by itself 2 hours after the final", async ({
  page,
}) => {
  await page.goto(`/en/games/${gameId}/postgame`);
  await page.getByRole("button", { name: "Finish the interview" }).click();
  await expect(page.getByRole("heading", { name: "Interview done" })).toBeVisible();
  await expect(page.getByText("Done", { exact: true }).first()).toBeVisible();
  await expect(generateButton(page)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Pick players" })).toHaveCount(0);
  // The answer can still be translated.
  await expect(page.getByRole("button", { name: "Translate to Chinese" })).toBeVisible();

  await page.goto("/en/postgame/archive");
  const row = page.getByRole("link", { name: new RegExp(`${away.short}.*${home.short}`) });
  await expect(row).toContainText("Done");
  await row.click();
  await expect(page).toHaveURL(new RegExp(`/en/games/${gameId}/postgame$`));
  await page.getByRole("button", { name: "Open again" }).click();
  await expect(generateButton(page)).toBeVisible();

  // ESPN says it ended over 2 hours ago: the next check finishes it by itself.
  const ended = new Date(Date.now() - 2 * 3_600_000 - 60_000).toISOString();
  await playTo(page, { state: "post", period: 4, clock: "0.0", detail: "Final", home: 110, away: 107, endedAt: ended });
  // The page reads ESPN's live game at most every few seconds: until it sees the end, read it again.
  await expect(async () => {
    await page.reload();
    await expect(page.getByText("Finished by itself 2 hours after the final", { exact: false })).toBeVisible({
      timeout: 2000,
    });
  }).toPass({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Open again" })).toHaveCount(0);
  await page.goto("/zh/postgame/archive");
  await expect(page.getByRole("link", { name: new RegExp(`${away.abbr}|勇士|骑士`) }).first()).toContainText(
    "自动完成",
  );
  await page.goto("/zh/postgame");
  await expect(page.getByRole("region", { name: "进行中" }).getByRole("listitem")).toHaveCount(0);
});
