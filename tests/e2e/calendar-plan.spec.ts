import { expect, type Page, type TestInfo } from "@playwright/test";
import { test } from "./own-account";

/**
 * Planning on the calendar: clashes (a second city on one trip is refused, the same city is fine), trips and
 * travel days added and changed from the calendar, and an event on a travel day moving the travel. Every test
 * saves data, so each has an account of its own (own-account.ts).
 */

const EASTERN = "America/New_York";
const KNICKS = "18";
const NETS = "17";
const CELTICS = "2";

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

    // A trip, from the header.
    const tripStart = addDays(game!.day, 10);
    await page.goto(`/en/calendar?month=${tripStart.slice(0, 7)}`);
    await page.getByRole("button", { name: "Add trip" }).click();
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
    let details = await openDay(page, travelDay, testInfo);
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
});
