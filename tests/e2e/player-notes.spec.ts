import { createClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";
import { E2E_PASSWORD, ensureAccount, field } from "./auth";
import { test } from "./own-account";

/**
 * Her private player notes: added, changed and deleted on the player page, found on the Notes page, shown beside a
 * game's prep, and out of reach of anyone else (row level security). And the player page's public off-court
 * reports from the brief: reputable outlets only, apart from her notes.
 */

// LeBron James.
const PLAYER = "1966";
const TOKEN = process.env.E2E_BRIEF_WRITE_TOKEN ?? "local-brief-token";

function publicClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const notesCard = (page: Page) => page.locator("#my-notes");

async function addNote(page: Page, kind: string, body: string, source?: string) {
  await notesCard(page).getByRole("button", { name: "Add", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New note" });
  await dialog.getByLabel("Type").selectOption({ label: kind });
  await dialog.getByRole("textbox", { name: "Note", exact: true }).fill(body);
  if (source) await dialog.getByLabel(/Source link/).fill(source);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(notesCard(page).getByText(body)).toBeVisible();
}

test("adds, changes and deletes notes on the player page, and finds them on the Notes page", async ({
  page,
  account,
}) => {
  await page.goto(`/en/players/${PLAYER}`);
  const card = notesCard(page);
  await expect(card.getByRole("heading", { name: "My notes" })).toBeVisible();
  await expect(card.getByText("Only you can see these")).toBeVisible();
  await expect(card.getByText(/No notes on him yet/)).toBeVisible();

  await addNote(page, "Likes", "Loves wine and fine dining", "https://www.espn.com/nba/story/_/id/1");
  await addNote(page, "Interview tips", "Ask about his kids before the game talk");
  await expect(card.getByRole("region", { name: "Likes" })).toContainText("Loves wine and fine dining");
  await expect(card.getByRole("link", { name: "espn.com" })).toHaveAttribute(
    "href",
    "https://www.espn.com/nba/story/_/id/1",
  );
  // Today's date, in her time zone, is the default.
  await expect(card.getByTestId("player-note")).toHaveCount(2);

  // A bad link is refused, with why.
  await card.getByRole("button", { name: "Add", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New note" });
  await dialog.getByRole("textbox", { name: "Note", exact: true }).fill("A note with a bad link");
  await dialog.getByLabel(/Source link/).evaluate((input: HTMLInputElement) => (input.type = "text"));
  await dialog.getByLabel(/Source link/).fill("javascript:alert(1)");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toContainText("https://");
  await dialog.getByRole("button", { name: "Close" }).click();

  // Change one.
  await card
    .getByTestId("player-note")
    .filter({ hasText: "Ask about his kids" })
    .getByRole("button", { name: "Edit note" })
    .click();
  const edit = page.getByRole("dialog", { name: "Edit note" });
  await edit.getByLabel("Type").selectOption({ label: "Topics to avoid" });
  await edit.getByRole("textbox", { name: "Note", exact: true }).fill("Don't ask about retirement");
  await edit.getByLabel("Date").fill("2026-11-20");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(edit).toBeHidden();
  const avoid = card.getByRole("region", { name: "Topics to avoid" });
  await expect(avoid).toContainText("Don't ask about retirement");
  await expect(avoid).toContainText("Nov 20, 2026");
  await expect(card.getByText("Ask about his kids")).toHaveCount(0);

  // They are saved for her account.
  const saved = await account.admin.from("player_notes").select("kind, body").eq("user_id", account.id);
  expect(saved.data?.map((n) => n.kind).sort()).toEqual(["avoid", "likes"]);

  // The Notes page lists and searches them, by word and by the player's name in either language.
  await page.goto("/en/notes");
  await expect(page.getByRole("heading", { level: 1, name: "Player notes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "LeBron James" })).toBeVisible();
  await expect(page.getByText("2 notes")).toBeVisible();
  const search = page.getByPlaceholder("Player, word or link");
  await search.fill("wine");
  await expect(page.getByText("1 note", { exact: true })).toBeVisible();
  await expect(page.getByText("Loves wine and fine dining")).toBeVisible();
  await expect(page.getByText("Don't ask about retirement")).toBeHidden();
  await search.fill("lebron");
  await expect(page.getByText("2 notes")).toBeVisible();
  await search.fill("nobody-like-this");
  await expect(page.getByText("No notes match")).toBeVisible();
  await search.fill("");
  await page.getByRole("button", { name: "Topics to avoid" }).click();
  await expect(page.getByText("1 note", { exact: true })).toBeVisible();
  await page.goto("/zh/notes");
  await page.getByPlaceholder("球员、关键词或链接").fill("勒布朗");
  await expect(page.getByRole("heading", { name: "勒布朗·詹姆斯" })).toBeVisible();

  // Delete one from the player page.
  await page.goto(`/en/players/${PLAYER}`);
  page.once("dialog", (d) => d.accept());
  await card
    .getByTestId("player-note")
    .filter({ hasText: "Don't ask about retirement" })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(card.getByText("Don't ask about retirement")).toHaveCount(0);
  await expect(card.getByTestId("player-note")).toHaveCount(1);
});

test("shows her notes on a game's players beside its prep", async ({ page, account }) => {
  const added = await account.admin.from("player_notes").insert({
    user_id: account.id,
    player_id: PLAYER,
    kind: "gossip",
    body: "Big fan of the Browns",
    noted_on: "2026-12-01",
  });
  expect(added.error).toBeNull();
  // His team today, as ESPN has it: players get traded.
  const bio = await fetch(`https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/${PLAYER}`);
  const team = ((await bio.json()) as { athlete?: { team?: { id?: string } } }).athlete?.team?.id;
  expect(team).toBeTruthy();
  await page.goto(`/en/teams/${team}`);
  await page
    .getByRole("link", { name: /^Pregame prep for / })
    .first()
    .click();
  await expect(page).toHaveURL(/\/en\/games\/\d+$/);
  const notes = page
    .locator(".glass")
    .filter({ has: page.getByRole("heading", { name: "My notes on these players" }) });
  await expect(notes.getByTestId("game-player-notes").filter({ hasText: "LeBron James" })).toContainText(
    "Big fan of the Browns",
  );
  await expect(notes.getByRole("link", { name: "All 1" })).toHaveAttribute("href", `/en/players/${PLAYER}#my-notes`);
});

test("nobody else can read, change or add to her notes", async ({ page, account }) => {
  const added = await account.admin
    .from("player_notes")
    .insert({
      user_id: account.id,
      player_id: PLAYER,
      kind: "background",
      body: "Private family detail",
      noted_on: "2026-12-01",
    })
    .select("id")
    .single();
  expect(added.error).toBeNull();

  const otherEmail = `e2e-notes-other-${account.id.slice(0, 8)}@example.test`;
  await ensureAccount(otherEmail);
  const other = publicClient();
  const signedIn = await other.auth.signInWithPassword({ email: otherEmail, password: E2E_PASSWORD });
  expect(signedIn.error).toBeNull();

  // Row level security: her notes aren't there for him, and he can't change, delete or write them as her.
  expect((await other.from("player_notes").select("id")).data).toEqual([]);
  await other.from("player_notes").update({ body: "changed" }).eq("id", added.data!.id);
  await other.from("player_notes").delete().eq("id", added.data!.id);
  const forged = await other
    .from("player_notes")
    .insert({ user_id: account.id, player_id: PLAYER, kind: "gossip", body: "forged", noted_on: "2026-12-01" });
  expect(forged.error).not.toBeNull();
  const hers = await account.admin.from("player_notes").select("body").eq("user_id", account.id);
  expect(hers.data).toEqual([{ body: "Private family detail" }]);

  // Signed out, the table says nothing.
  expect((await publicClient().from("player_notes").select("id")).data ?? []).toEqual([]);

  // On the site, she sees hers and his player page shows none of them.
  await page.goto("/en/notes");
  await expect(page.getByText("Private family detail")).toBeVisible();
  // Signed out to begin with: a context made in a test starts with the project's (her) session otherwise.
  const context = await page
    .context()
    .browser()!
    .newContext({ baseURL: new URL(page.url()).origin, storageState: { cookies: [], origins: [] } });
  const his = await context.newPage();
  await his.goto(`/en/login?next=${encodeURIComponent(`/en/players/${PLAYER}`)}`);
  await field(his, "Email").fill(otherEmail);
  await field(his, "Password").fill(E2E_PASSWORD);
  await his.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(his).toHaveURL(new RegExp(`/en/players/${PLAYER}$`));
  await expect(his.locator("#my-notes").getByText(/No notes on him yet/)).toBeVisible();
  await expect(his.getByText("Private family detail")).toHaveCount(0);
  await context.close();
  await other.auth.signOut();
});

test("the player page shows public off-court reports from reporting outlets, apart from her notes", async ({
  page,
}) => {
  const db = publicClient();
  const now = Date.now();
  const item = (over: Record<string, unknown>) => ({
    kind: "news",
    summary: null,
    byline: null,
    reporter: null,
    paywalled: false,
    game_id: null,
    body: null,
    teams: ["13"],
    players: [PLAYER],
    topic: "offcourt",
    ...over,
  });
  const { error } = await db.rpc("add_news_items", {
    token: TOKEN,
    items: [
      item({
        id: "e2e:notes:espn-offcourt",
        source: "espn",
        title: "LeBron James launches a new charity in Akron",
        url: "https://www.espn.com/nba/story/_/id/e2e-charity",
        published_at: new Date(now - 26 * 3_600_000).toISOString(),
      }),
      // A rumor site's item, and an on-court one, stay off the card.
      item({
        id: "e2e:notes:hr-offcourt",
        source: "hoopsrumors",
        title: "LeBron James business rumor roundup",
        url: "https://www.hoopsrumors.com/e2e",
        published_at: new Date(now - 2 * 3_600_000).toISOString(),
      }),
      item({
        id: "e2e:notes:espn-game",
        source: "espn",
        topic: "game",
        title: "LeBron James scores 40 in a win",
        url: "https://www.espn.com/nba/recap/e2e",
        published_at: new Date(now - 3_600_000).toISOString(),
      }),
    ],
  });
  expect(error).toBeNull();

  await page.goto(`/en/players/${PLAYER}`);
  const reports = page.locator(".glass").filter({ has: page.getByRole("heading", { name: "Public reports" }) });
  await expect(reports.getByText(/Off-court news from ESPN, The Athletic/)).toBeVisible();
  const report = reports.getByTestId("public-report").filter({ hasText: "new charity in Akron" });
  await expect(report).toHaveCount(1);
  // Other runs may have added reports of their own; the rumor site's and the game's never show.
  await expect(reports.getByText("business rumor roundup")).toHaveCount(0);
  await expect(reports.getByText("scores 40 in a win")).toHaveCount(0);
  await expect(report.getByRole("link", { name: "LeBron James launches a new charity in Akron" })).toHaveAttribute(
    "href",
    "https://www.espn.com/nba/story/_/id/e2e-charity",
  );
  await expect(report).toContainText("ESPN");
  // Her notes are a card of their own.
  await expect(notesCard(page).getByText("LeBron James launches")).toHaveCount(0);

  await page.goto(`/zh/players/${PLAYER}`);
  await expect(page.getByRole("heading", { name: "公开报道" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "我的笔记" })).toBeVisible();
});
