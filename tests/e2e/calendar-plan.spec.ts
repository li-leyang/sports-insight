import { expect, type Page, type TestInfo } from "@playwright/test";
import { test } from "./own-account";

/**
 * Planning on the calendar: clashes (a second city on one trip is refused, the same city is fine, games back to
 * back in two cities far apart), trips and travel days added and changed from the calendar, where the travel
 * after a stay goes and the route with it, an event on a travel day moving the travel, and the days of trips and
 * events changed by dragging their edges (or, from a keyboard, in their forms). Every test saves data, so each
 * has an account of its own (own-account.ts).
 */

const EASTERN = "America/New_York";
const KNICKS = "18";
const NETS = "17";
const CELTICS = "2";
const NUGGETS = "7";
const SIXERS = "20";

interface HomeGame {
  id: string;
  /** Local day at the arena (all three teams play in Eastern time). */
  day: string;
}

const easternDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: EASTERN }).format(new Date(iso));
const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const between = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** A team's home games still to come (from tomorrow), from ESPN, as the picker lists them. */
async function homeGames(page: Page, teamId: string): Promise<HomeGame[]> {
  const res = await page.request.get(
    `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/${teamId}/schedule`,
    { timeout: 15_000 },
  );
  if (!res.ok()) return [];
  const { events } = (await res.json()) as {
    events: {
      id: string;
      date: string;
      competitions: {
        competitors: { homeAway: string; team: { id: string } }[];
        status?: { type?: { state?: string } };
      }[];
    }[];
  };
  const tomorrow = addDays(easternDay(new Date().toISOString()), 1);
  return events
    .filter((e) => {
      const c = e.competitions[0];
      return (
        c.status?.type?.state === "pre" && c.competitors.some((x) => x.homeAway === "home" && x.team.id === teamId)
      );
    })
    .map((e) => ({ id: e.id, day: easternDay(e.date) }))
    .filter((g) => g.day >= tomorrow);
}

/**
 * A Knicks and a Nets home game a few days apart, and a Celtics home game after both: a New York trip that can
 * take the first two (one city) but not the third.
 */
async function findTrio(page: Page) {
  const [knicks, nets, celtics] = await Promise.all([KNICKS, NETS, CELTICS].map((id) => homeGames(page, id)));
  for (const k of knicks)
    for (const n of nets) {
      if (n.day === k.day || Math.abs(between(k.day, n.day)) > 5) continue;
      const last = k.day > n.day ? k.day : n.day;
      const c = celtics.find((g) => between(last, g.day) >= 2 && between(last, g.day) <= 5);
      if (c) return { k, n, c, first: k.day < n.day ? k.day : n.day };
    }
  return undefined;
}

/** Opens a day's details: a held card with a mouse, a sheet on a phone. */
async function openDay(page: Page, day: string, testInfo: TestInfo) {
  await page.goto(`/en/calendar?month=${day.slice(0, 7)}`);
  const cell = page.locator(`[data-day="${day}"]`);
  await (testInfo.project.name === "phone" ? cell.tap() : cell.click());
  const details = page.getByRole("dialog").filter({ has: page.getByRole("button", { name: "Add", exact: true }) });
  await expect(details).toBeVisible();
  return details;
}

test.describe("calendar planning", () => {
  test("a Boston game on a New York trip is refused, the Nets are fine, and splitting the trip resolves it", async ({
    page,
    account,
  }, testInfo) => {
    test.slow();
    const trio = await findTrio(page);
    test.skip(!trio, "No Knicks, Nets and Celtics home games close enough together on the schedule");
    const { k, n, c, first } = trio!;
    const { admin, id: userId } = account;
    const { data: trip } = await admin
      .from("trips")
      .insert({
        user_id: userId,
        name: "E2E New York trip",
        city: "New York",
        starts_on: addDays(first, -1),
        ends_on: addDays(c.day, 1),
      })
      .select("id")
      .single();
    expect((await admin.from("my_games").insert({ user_id: userId, game_id: k.id, team_id: KNICKS })).error).toBeNull();

    await page.goto("/en/calendar");
    await page.getByRole("button", { name: "Add games" }).click();
    const sheet = page.getByRole("dialog");
    // Boston: the picker says it clashes before the tap, and the tap is refused with why and what to do.
    await sheet.getByRole("button", { name: /Celtics/ }).click();
    const boston = sheet.locator(`[data-game="${c.id}"]`);
    await expect(boston).toContainText(testInfo.project.name === "phone" ? "Clash" : "Clashes with your plans");
    await boston.click();
    const refusal = sheet.getByRole("alert");
    await expect(refusal).toContainText("Not added yet");
    await expect(refusal.getByRole("region", { name: "Two cities on one trip" })).toContainText(
      /E2E New York trip is in New York, but you also cover .+ in Boston/,
    );
    await expect(boston).toHaveAttribute("aria-pressed", "false");
    await refusal.getByRole("button", { name: "Cancel" }).click();
    await expect(refusal).toBeHidden();

    // Brooklyn is New York: added at once.
    await sheet.getByRole("button", { name: "All teams" }).click();
    await sheet.getByRole("button", { name: /Nets/ }).click();
    const brooklyn = sheet.locator(`[data-game="${n.id}"]`);
    await expect(brooklyn).not.toContainText("Clashes");
    await brooklyn.click();
    await expect(brooklyn).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(async () =>
        (await admin.from("my_games").select("game_id").eq("user_id", userId)).data?.map((r) => r.game_id).sort(),
      )
      .toEqual([k.id, n.id].sort());

    // Added anyway, the clash is kept: quiet on the calendar, with Undo.
    await sheet.getByRole("button", { name: "All teams" }).click();
    await sheet.getByRole("button", { name: /Celtics/ }).click();
    await sheet.locator(`[data-game="${c.id}"]`).click();
    await sheet.getByRole("button", { name: "Add anyway" }).click();
    await expect(sheet.locator(`[data-game="${c.id}"]`)).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(async () => (await admin.from("calendar_conflict_acks").select("conflict_key").eq("user_id", userId)).data)
      .toEqual([{ conflict_key: `tripCities:game:${c.id}+trip:${trip!.id}` }]);
    await page.keyboard.press("Escape");

    let details = await openDay(page, c.day, testInfo);
    await expect(page.locator(`[data-day="${c.day}"]`)).toHaveAttribute("data-conflict", "kept");
    const clash = details.getByRole("region", { name: "Two cities on one trip" });
    await expect(clash).toContainText("Kept");
    // Undone, it's a clash again: red on its days, and counted above the month.
    await clash.getByRole("button", { name: "Undo" }).click();
    await expect(page.locator(`[data-day="${c.day}"]`)).toHaveAttribute("data-conflict", "hard");
    await expect(page.locator("[data-month-conflicts]")).toContainText("Two cities on one trip");

    // The fix it offers: a travel day to Boston between the cities, as two trips.
    details = await openDay(page, c.day, testInfo);
    await details.getByRole("button", { name: /^Travel to Boston on .+: two trips$/ }).click();
    await expect(page.locator(`[data-day="${c.day}"]`)).not.toHaveAttribute("data-conflict");
    const { data: trips } = await admin
      .from("trips")
      .select("name, city, starts_on, ends_on")
      .eq("user_id", userId)
      .order("starts_on");
    expect(trips?.map((t) => t.city)).toEqual(["New York", "Boston"]);
    expect(trips![0].ends_on).toBe(trips![1].starts_on);
  });

  test("adds a trip and a travel day from the calendar, and an event on a travel day moves the travel", async ({
    page,
    account,
  }, testInfo) => {
    test.slow();
    const celtics = await homeGames(page, CELTICS);
    // A Boston game at least a few days out, with no other covered game: from San Francisco, the day before it
    // is the travel day.
    const game = celtics.find((g) => between(easternDay(new Date().toISOString()), g.day) >= 4);
    test.skip(!game, "No Celtics home game ahead on the schedule");
    const { admin, id: userId } = account;

    // A trip, from a day's Add (the header has Add event and Add games only).
    const tripStart = addDays(game!.day, 10);
    let details = await openDay(page, tripStart, testInfo);
    await expect(page.getByRole("button", { name: "Add trip" })).toHaveCount(0);
    await details.getByRole("button", { name: "Add", exact: true }).click();
    await page
      .getByRole("dialog", { name: /^Add to / })
      .getByRole("button", { name: "Trip" })
      .click();
    let form = page.getByRole("dialog", { name: "Add trip" });
    await form.getByLabel("Trip name").fill("E2E Phoenix trip");
    await form.getByLabel(/^Main city/).fill("Phoenix");
    await form.getByLabel("From", { exact: true }).fill(tripStart);
    await form.getByLabel("To", { exact: true }).fill(addDays(tripStart, 2));
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form).toBeHidden();
    await expect(page.locator(`[data-day="${addDays(tripStart, 1)}"]`)).toHaveAttribute("data-away", "true");

    // A travel day, from a day's Add.
    const travelDay = addDays(tripStart, 5);
    details = await openDay(page, travelDay, testInfo);
    await details.getByRole("button", { name: "Add", exact: true }).click();
    await page
      .getByRole("dialog", { name: /^Add to / })
      .getByRole("button", { name: "Travel day" })
      .click();
    form = page.getByRole("dialog", { name: "Add to calendar" });
    await expect(form.getByRole("button", { name: "Travel day", pressed: true })).toBeVisible();
    await form.getByLabel("Title").fill("Drive to Sacramento");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form).toBeHidden();
    await expect(page.locator(`[data-day="${travelDay}"]`)).toHaveAttribute("data-layout", "travel");

    // A game in Boston: the day before is a travel day her game calls for.
    expect(
      (await admin.from("my_games").insert({ user_id: userId, game_id: game!.id, team_id: CELTICS })).error,
    ).toBeNull();
    const before = addDays(game!.day, -1);
    details = await openDay(page, before, testInfo);
    await expect(page.locator(`[data-day="${before}"]`)).toHaveAttribute("data-layout", "travel");
    await details.getByRole("button", { name: "Add", exact: true }).click();
    await page
      .getByRole("dialog", { name: /^Add to / })
      .getByRole("button", { name: "Event" })
      .click();
    form = page.getByRole("dialog", { name: "Add to calendar" });
    await form.getByLabel("Title").fill("E2E practice interview");
    // The form says the day is a travel day, and moves the travel out of the interview's way: for work at the
    // game's city, to the day before.
    const choice = form.locator("[data-travel-choice]");
    await expect(choice).toContainText("is a travel day");
    const dayBefore = addDays(before, -1);
    await expect(choice.getByRole("radio", { checked: true })).toHaveAccessibleName(/^Travel on .+ instead$/);
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form).toBeHidden();
    // The event has the day; the travel moved to the day before, and nothing clashes.
    await expect(page.locator(`[data-day="${dayBefore}"]`)).toHaveAttribute("data-layout", "travel");
    await expect(page.locator(`[data-day="${before}"]`)).not.toHaveAttribute("data-layout", "travel");
    await expect(page.locator(`[data-day="${before}"]`)).not.toHaveAttribute("data-conflict");
    const { data: moves } = await admin.from("travel_day_moves").select("stay_id, leg, day").eq("user_id", userId);
    expect(moves).toEqual([{ stay_id: game!.id, leg: "in", day: dayBefore }]);

    // And the travel day itself can be moved back, from its row.
    details = await openDay(page, dayBefore, testInfo);
    const row = details.getByRole("button", { name: /Travel to Boston, Change travel day/ });
    await expect(row).toContainText("Moved from");
    await row.click();
    form = page.getByRole("dialog", { name: "Travel day" });
    await expect(form).toContainText("Your games call for travel on");
    await form.getByRole("button", { name: /^Back to / }).click();
    await expect(form).toBeHidden();
    await expect(page.locator(`[data-day="${before}"]`)).toHaveAttribute("data-conflict", "soft");
  });

  test("sends the travel after a game to another city, and the next trip sets off from there", async ({
    page,
    account,
  }, testInfo) => {
    test.slow();
    // A Nuggets home game, then a Celtics or 76ers home game three to six days later: from San Francisco she
    // would fly home in between.
    const [denver, ...east] = await Promise.all([NUGGETS, CELTICS, SIXERS].map((id) => homeGames(page, id)));
    const today = easternDay(new Date().toISOString());
    let pair: { d: HomeGame; e: HomeGame; team: string; city: string } | undefined;
    for (const d of denver.filter((g) => between(today, g.day) >= 2))
      for (const [i, games] of east.entries()) {
        const e = games.find((g) => between(d.day, g.day) >= 3 && between(d.day, g.day) <= 6);
        if (e && !pair) pair = { d, e, team: [CELTICS, SIXERS][i], city: ["Boston", "Philadelphia"][i] };
      }
    test.skip(!pair, "No Nuggets home game with a Celtics or 76ers home game a few days after it");
    const { d, e, team, city } = pair!;
    const { admin, id: userId } = account;
    for (const [game_id, team_id] of [
      [d.id, NUGGETS],
      [e.id, team],
    ])
      expect((await admin.from("my_games").insert({ user_id: userId, game_id, team_id })).error).toBeNull();

    // The day after the Denver game she flies home; she goes to Chicago instead.
    const outDay = addDays(d.day, 1);
    let details = await openDay(page, outDay, testInfo);
    await expect(details.getByRole("region", { name: "Route" }).locator("[data-route-chain]")).toHaveText(
      "San Francisco → Denver → San Francisco",
    );
    await details.getByRole("button", { name: /^Leave Denver, Change travel day/ }).click();
    let form = page.getByRole("dialog", { name: "Travel day" });
    const where = form.getByRole("group", { name: "Where to after the games" });
    await expect(where.getByRole("radio", { name: "Home (San Francisco)" })).toBeChecked();
    await where.getByRole("radio", { name: "Another city" }).check();
    await where.getByRole("combobox", { name: "City" }).fill("Chicago");
    // Before saving, the route says what changes: from Chicago on to the next game, then home.
    await expect(form.getByRole("region", { name: "Route" }).locator("[data-route-chain]")).toHaveText(
      `San Francisco → Denver → Chicago → ${city} → San Francisco`,
    );
    await form.getByRole("button", { name: "Save", exact: true }).click();
    await expect(form).toBeHidden();
    await expect
      .poll(async () => (await admin.from("travel_destinations").select("stay_id, city").eq("user_id", userId)).data)
      .toEqual([{ stay_id: d.id, city: "Chicago" }]);

    // On the calendar: Denver to Chicago, and the trip to the next game sets off from Chicago, not home.
    details = await openDay(page, outDay, testInfo);
    const row = details.getByRole("button", { name: /^Denver → Chicago, Change travel day/ });
    await expect(row).toContainText("Not going home");
    const route = details.getByRole("region", { name: "Route" });
    await expect(route.locator("[data-route-chain]")).toHaveText(
      `San Francisco → Denver → Chicago → ${city} → San Francisco`,
    );
    const inDay = addDays(e.day, -1);
    await expect(route.locator("li")).toHaveCount(4);
    await expect(route.locator("li").nth(2)).toContainText(`Chicago → ${city}`);
    details = await openDay(page, inDay, testInfo);
    await expect(
      details.getByRole("button", { name: new RegExp(`^Chicago → ${city}, Change travel day`) }),
    ).toBeVisible();
    // The days in Chicago are days away.
    await expect(page.locator(`[data-day="${addDays(outDay, 1)}"]`)).toHaveAttribute("data-away", "true");

    // Home instead: back as it was.
    await details
      .getByRole("region", { name: "Route" })
      .getByRole("button", { name: /Denver → Chicago, Change$/ })
      .click();
    form = page.getByRole("dialog", { name: "Travel day" });
    await form.getByRole("button", { name: "Go home instead" }).click();
    await expect(form).toBeHidden();
    await expect
      .poll(async () => (await admin.from("travel_destinations").select("stay_id").eq("user_id", userId)).data)
      .toEqual([]);
    details = await openDay(page, outDay, testInfo);
    await expect(details.getByRole("button", { name: /^Leave Denver, Change travel day/ })).toBeVisible();
  });

  test("flags games back to back in two cities far apart, but not a short drive", async ({
    page,
    account,
  }, testInfo) => {
    test.slow();
    const schedules = new Map<string, HomeGame[]>();
    const games = async (team: string) => {
      if (!schedules.has(team)) schedules.set(team, await homeGames(page, team));
      return schedules.get(team)!;
    };
    /** Home games of two teams on consecutive days, the first team's first, at least 3 days from `avoid`. */
    const consecutive = async (pairs: [string, string][], avoid: string[] = []) => {
      for (const [a, b] of pairs) {
        const later = await games(b);
        for (const g of await games(a)) {
          const next = later.find((h) => h.day === addDays(g.day, 1));
          if (next && avoid.every((day) => Math.abs(between(day, g.day)) > 3)) return { a, b, first: g, second: next };
        }
      }
      return undefined;
    };
    // Far: Denver and Boston, New York or Los Angeles. Short: the Knicks and the Nets, the 76ers and the Knicks.
    const far = await consecutive([
      [NUGGETS, CELTICS],
      [CELTICS, NUGGETS],
      [NUGGETS, KNICKS],
      [KNICKS, NUGGETS],
      [CELTICS, "13"],
      ["13", CELTICS],
    ]);
    const near = await consecutive(
      [
        [SIXERS, KNICKS],
        [KNICKS, SIXERS],
        [SIXERS, NETS],
        [NETS, SIXERS],
        [KNICKS, NETS],
        [NETS, KNICKS],
      ],
      far ? [far.first.day] : [],
    );
    test.skip(!far || !near, "No back-to-back home games of those teams on the schedule");
    const { admin, id: userId } = account;
    for (const p of [far!, near!])
      for (const [game_id, team_id] of [
        [p.first.id, p.a],
        [p.second.id, p.b],
      ])
        expect((await admin.from("my_games").insert({ user_id: userId, game_id, team_id })).error).toBeNull();

    const details = await openDay(page, far!.second.day, testInfo);
    await expect(page.locator(`[data-day="${far!.second.day}"]`)).toHaveAttribute("data-conflict", "hard");
    await expect(details.getByRole("region", { name: "Back to back in two cities" })).toContainText(
      /are on consecutive days, about .+ (km apart: a flight|h apart by car)/,
    );
    // The short drive: no clash, and the travel day says how long the drive is.
    const nearDetails = await openDay(page, near!.second.day, testInfo);
    await expect(page.locator(`[data-day="${near!.second.day}"]`)).not.toHaveAttribute("data-conflict");
    await expect(nearDetails.getByRole("region", { name: "Back to back in two cities" })).toHaveCount(0);
    if (near!.a === SIXERS || near!.b === SIXERS)
      await expect(nearDetails.getByRole("button", { name: /Change travel day/ })).toContainText(/About 2 h by car/);
  });

  /**
   * A Boston trip that ends a few days before a covered Knicks game, all in one month: dragging the trip's end
   * onto the game day would put a New York game on a Boston trip.
   */
  async function bostonTripBeforeKnicks(page: Page) {
    const knicks = await homeGames(page, KNICKS);
    const tomorrow = addDays(easternDay(new Date().toISOString()), 1);
    return knicks.find((g) => addDays(g.day, -6) >= tomorrow && addDays(g.day, -6).slice(0, 7) === g.day.slice(0, 7));
  }

  test("drags a trip's and an event's edges with a mouse, with clashes shown as it drags", async ({
    page,
    account,
  }, testInfo) => {
    test.slow();
    test.skip(testInfo.project.name === "phone", "A mouse drags the grips; a phone holds the day, then drags");
    const game = await bostonTripBeforeKnicks(page);
    test.skip(!game, "No Knicks home game far enough ahead with its week in one month");
    const { admin, id: userId } = account;
    const tripEnd = addDays(game!.day, -3);
    const { data: trip } = await admin
      .from("trips")
      .insert({
        user_id: userId,
        name: "E2E Boston trip",
        city: "Boston",
        starts_on: addDays(game!.day, -5),
        ends_on: tripEnd,
      })
      .select("id")
      .single();
    expect(
      (await admin.from("my_games").insert({ user_id: userId, game_id: game!.id, team_id: KNICKS })).error,
    ).toBeNull();
    const eventDay = addDays(game!.day, -6);
    const { data: event } = await admin
      .from("events")
      .insert({ user_id: userId, title: "E2E practice", type: "practice", starts_on: eventDay })
      .select("id")
      .single();

    await page.goto(`/en/calendar?month=${game!.day.slice(0, 7)}`);
    const cell = (day: string) => page.locator(`[data-day="${day}"]`);
    const status = page.locator("[data-drag-status]");
    /** Grabs an edge's grip (it shows on hover) and moves to a day, without letting go. */
    const grabTo = async (edge: string, from: string, to: string) => {
      await cell(from).hover();
      const grip = page.locator(`[data-edge="${edge}"]`);
      await expect(grip).toBeVisible();
      const box = (await grip.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await moveTo(to);
    };
    const moveTo = async (day: string) => {
      const box = (await cell(day).boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
    };

    // A day longer: the edge snaps to the day, the days it covers show, and nothing clashes.
    const longer = addDays(tripEnd, 1);
    await grabTo(`trip:${trip!.id}:end`, tripEnd, longer);
    await expect(status).toContainText("E2E Boston trip");
    await expect(status).toContainText("No clashes");
    await expect(cell(longer)).toHaveAttribute("data-drag", "edge");
    await expect(cell(tripEnd)).toHaveAttribute("data-drag", "range");
    // On to the Knicks game: the clash shows while she drags, on the day and above the calendar.
    await moveTo(game!.day);
    await expect(status).toContainText("Clashes: Two cities on one trip");
    await expect(cell(game!.day)).toHaveAttribute("data-conflict", "hard");
    // Escape puts it back.
    await page.keyboard.press("Escape");
    await expect(status).toBeHidden();
    await expect(cell(game!.day)).not.toHaveAttribute("data-conflict");
    await page.mouse.up();

    // Let go a day longer: saved at once.
    await grabTo(`trip:${trip!.id}:end`, tripEnd, longer);
    await page.mouse.up();
    await expect(status).toBeHidden();
    await expect
      .poll(async () => (await admin.from("trips").select("ends_on").eq("id", trip!.id).single()).data?.ends_on)
      .toBe(longer);
    await expect(page.getByRole("dialog")).toBeHidden();

    // Let go on the game day: the trip's form opens with the new end and the clash, to save anyway.
    await expect(cell(longer)).toHaveAttribute("data-away", "true");
    await grabTo(`trip:${trip!.id}:end`, longer, game!.day);
    await page.mouse.up();
    const form = page.getByRole("dialog", { name: "Edit trip" });
    await expect(form.getByLabel("To", { exact: true })).toHaveValue(game!.day);
    await expect(form.getByRole("region", { name: "Two cities on one trip" })).toBeVisible();
    await form.getByRole("button", { name: "Save anyway" }).click();
    await expect(form).toBeHidden();
    await expect
      .poll(async () => (await admin.from("trips").select("ends_on").eq("id", trip!.id).single()).data?.ends_on)
      .toBe(game!.day);
    await expect(cell(game!.day)).toHaveAttribute("data-conflict", "kept");

    // An event's chip has grips too: a one-day practice dragged over two days.
    await grabTo(`event:${event!.id}:end`, eventDay, addDays(eventDay, 1));
    await expect(status).toContainText("E2E practice");
    await page.mouse.up();
    await expect
      .poll(async () => (await admin.from("events").select("starts_on, ends_on").eq("id", event!.id).single()).data)
      .toEqual({ starts_on: eventDay, ends_on: addDays(eventDay, 1) });
  });

  test("changes a trip's days from its form, the keyboard's way to drag, with the clash shown first", async ({
    page,
    account,
  }, testInfo) => {
    test.slow();
    const game = await bostonTripBeforeKnicks(page);
    test.skip(!game, "No Knicks home game far enough ahead with its week in one month");
    const { admin, id: userId } = account;
    const { data: trip } = await admin
      .from("trips")
      .insert({
        user_id: userId,
        name: "E2E Boston trip",
        city: "Boston",
        starts_on: addDays(game!.day, -5),
        ends_on: addDays(game!.day, -3),
      })
      .select("id")
      .single();
    expect(
      (await admin.from("my_games").insert({ user_id: userId, game_id: game!.id, team_id: KNICKS })).error,
    ).toBeNull();

    const details = await openDay(page, addDays(game!.day, -4), testInfo);
    await details.getByRole("region", { name: "E2E Boston trip" }).getByRole("button", { name: "Edit trip" }).click();
    const form = page.getByRole("dialog", { name: "Edit trip" });
    await form.getByLabel("To", { exact: true }).fill(game!.day);
    await expect(form.getByRole("region", { name: "Two cities on one trip" })).toBeVisible();
    // Not what she meant: a day earlier fits.
    await form.getByLabel("To", { exact: true }).fill(addDays(game!.day, -2));
    await expect(form.getByRole("region", { name: "Two cities on one trip" })).toBeHidden();
    await form.getByRole("button", { name: "Save", exact: true }).click();
    await expect(form).toBeHidden();
    await expect
      .poll(async () => (await admin.from("trips").select("ends_on").eq("id", trip!.id).single()).data?.ends_on)
      .toBe(addDays(game!.day, -2));
  });

  test("a finger holds a trip's last day, then drags it: the page doesn't scroll and the day doesn't open", async ({
    page,
    account,
  }, testInfo) => {
    test.slow();
    test.skip(testInfo.project.name !== "phone", "Touch: the phone's");
    const game = await bostonTripBeforeKnicks(page);
    test.skip(!game, "No Knicks home game far enough ahead with its week in one month");
    const { admin, id: userId } = account;
    const tripEnd = addDays(game!.day, -3);
    const { data: trip } = await admin
      .from("trips")
      .insert({
        user_id: userId,
        name: "E2E Boston trip",
        city: "Boston",
        starts_on: addDays(game!.day, -5),
        ends_on: tripEnd,
      })
      .select("id")
      .single();
    await page.goto(`/en/calendar?month=${game!.day.slice(0, 7)}`);
    const cell = (day: string) => page.locator(`[data-day="${day}"]`);
    // Real touches, through the browser's input (Playwright's own touchscreen only taps).
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    await expect(cell(tripEnd)).toHaveAttribute("data-away", "true");
    await cell(tripEnd).scrollIntoViewIfNeeded();
    const from = (await cell(tripEnd).boundingBox())!;
    const longer = addDays(tripEnd, 1);
    const to = (await cell(longer).boundingBox())!;
    const scrollY = await page.evaluate(() => window.scrollY);
    // The right half of the day: the trip's end.
    await touch("touchStart", from.x + from.width * 0.75, from.y + from.height / 2);
    await page.waitForTimeout(700);
    for (let i = 1; i <= 8; i++)
      await touch(
        "touchMove",
        from.x + from.width * 0.75 + ((to.x + to.width / 2 - from.x - from.width * 0.75) * i) / 8,
        from.y + from.height / 2 + ((to.y - from.y) * i) / 8,
      );
    await expect(page.locator("[data-drag-status]")).toContainText("No clashes");
    await expect(cell(longer)).toHaveAttribute("data-drag", "edge");
    await touch("touchEnd");
    await expect
      .poll(async () => (await admin.from("trips").select("ends_on").eq("id", trip!.id).single()).data?.ends_on)
      .toBe(longer);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("weather alerts where a trip goes show on its days, say why they matter, and come to the bell", async ({
    page,
    account,
  }, testInfo) => {
    test.slow();
    // The stand-in's made-up town (tests/e2e/mock-ai.mjs): heavy snow the day after tomorrow, then a big thaw,
    // and a Winter Storm Warning over both. Its days are Central time.
    const central = (n: number) =>
      addDays(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date()), n);
    const { admin, id: userId } = account;
    const snow = central(2);
    const thaw = central(3);
    expect(
      (
        await admin.from("trips").insert({
          user_id: userId,
          name: "E2E Snowfield trip",
          city: "E2E Snowfield",
          starts_on: central(1),
          ends_on: central(4),
        })
      ).error,
    ).toBeNull();

    // On the day: the official warning (the forecast's heavy snow is the same news, so it isn't said twice),
    // with what it means for getting there.
    let details = await openDay(page, snow, testInfo);
    let alerts = details.getByRole("region", { name: "Weather alerts" });
    await expect(alerts).toContainText("Winter Storm Warning in E2E Snowfield");
    await expect(alerts).toContainText("National Weather Service");
    await expect(alerts).toContainText("Heavy snow cancels flights");
    await expect(alerts.locator("[data-alert]")).toHaveCount(1);
    await expect(alerts.locator("[data-alert]")).toHaveAttribute("data-alert", "severe");
    // The thaw the day after: a swing to pack for, beside the warning.
    details = await openDay(page, thaw, testInfo);
    alerts = details.getByRole("region", { name: "Weather alerts" });
    await expect(alerts).toContainText("Big temperature swing in E2E Snowfield");
    await expect(alerts).toContainText("pack for both");
    // Days without any stay quiet.
    details = await openDay(page, central(1), testInfo);
    await expect(details.getByRole("region", { name: "Weather alerts" })).toBeHidden();

    // In the bell: unread, with why, and its link opens the day.
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /^Notifications/ }).click();
    const item = page.locator('[data-key="weather:nws:urn:oid:e2e.snowfield.winter-storm"]');
    await expect(item).toContainText("Winter Storm Warning in E2E Snowfield");
    await expect(item).toContainText("Heavy snow cancels flights");
    await expect(item).toHaveAttribute("data-unread", "true");
    await expect(page.locator(`[data-key^="weather:tempSwing:${thaw}:"]`)).toBeVisible();
    await item.click();
    await expect(page).toHaveURL(new RegExp(`/en/calendar\\?month=${snow.slice(0, 7)}&day=${snow}$`));
    await expect(
      page.getByRole("dialog").getByRole("region", { name: "Weather alerts" }).filter({ hasText: "Winter Storm" }),
    ).toBeVisible();
    await expect
      .poll(async () => (await admin.from("notification_reads").select("key").eq("user_id", userId)).data)
      .toEqual([{ key: "weather:nws:urn:oid:e2e.snowfield.winter-storm" }]);
  });
});
