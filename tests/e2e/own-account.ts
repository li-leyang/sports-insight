import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { expect, test as base } from "@playwright/test";
import { adminClient, ensureAccount, signIn } from "./auth";

/**
 * An account of the test's own, for tests that save data (games, trips, events, profile settings). On the
 * shared signed-in account they raced the run's other tests and any other checkout running the suite against
 * the same Supabase project, which reset the account under them.
 *
 * Each worker of each project in each checkout has its own account, signed in once and kept in
 * `playwright/.auth/` (Supabase limits sign-ins, so not one per test). Every test starts it empty: nothing
 * saved, and the profile's defaults (home in San Francisco, both holiday sets, no team schedules).
 */
export interface OwnAccount {
  id: string;
  email: string;
  admin: ReturnType<typeof adminClient>;
  /** Saves profile settings, e.g. `{ calendar_team_ids: ["2"] }`. */
  setProfile: (patch: Record<string, unknown>) => Promise<void>;
}

interface OwnSession {
  id: string;
  email: string;
  storageState: string;
}

/** Accounts made here start with this. */
const OWN_ACCOUNT_PREFIX = "e2e-own-";

/** This checkout, so two worktrees running the suite at once don't share accounts. */
const checkout = createHash("sha256").update(process.cwd()).digest("hex").slice(0, 8);

export const test = base.extend<{ account: OwnAccount }, { ownSession: OwnSession }>({
  ownSession: [
    async ({ browser }, provide, workerInfo) => {
      const name = workerInfo.project.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
      const email = `${OWN_ACCOUNT_PREFIX}${checkout}-${name}-${workerInfo.parallelIndex}@example.test`;
      const storageState = `playwright/.auth/own-${checkout}-${name}-${workerInfo.parallelIndex}.json`;
      const id = await ensureAccount(email);

      const baseURL = workerInfo.project.use.baseURL;
      const signedIn = async () => {
        if (!existsSync(storageState)) return false;
        const context = await browser.newContext({ baseURL, storageState });
        const page = await context.newPage();
        await page.goto("/en/profile");
        const ok = !page.url().includes("/login");
        // Keep the session as the check left it: a refreshed one replaces the old, which is then used up.
        if (ok) await context.storageState({ path: storageState });
        await context.close();
        return ok;
      };
      if (!(await signedIn())) {
        const context = await browser.newContext({ baseURL });
        const page = await context.newPage();
        await signIn(page, email);
        await context.storageState({ path: storageState });
        await context.close();
      }
      await provide({ id, email, storageState });
    },
    { scope: "worker" },
  ],
  // The test's browser is signed in to the worker's own account instead of the shared one.
  storageState: async ({ ownSession }, provide) => provide(ownSession.storageState),
  account: async ({ ownSession }, provide) => {
    const admin = adminClient();
    const { id, email } = ownSession;
    // Empty, whatever the last test on this worker left.
    for (const table of [
      "my_games",
      "trips",
      "events",
      "travel_day_moves",
      "travel_destinations",
      "calendar_conflict_acks",
      "social_accounts",
      "profiles",
      "notification_reads",
      "player_notes",
    ] as const) {
      expect((await admin.from(table).delete().eq("user_id", id)).error).toBeNull();
    }
    await provide({
      id,
      email,
      admin,
      setProfile: async (patch) => {
        const saved = await admin.from("profiles").upsert({ user_id: id, ...patch });
        expect(saved.error).toBeNull();
      },
    });
  },
});
