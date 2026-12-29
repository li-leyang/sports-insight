/**
 * The Gmail link in the end-to-end tests: the app talks to tests/e2e/google-mock.mjs instead of Google,
 * with throwaway credentials. Shared by the Playwright config (the app's environment) and the tests.
 */
import { isLocalSupabase } from "./auth";

const appPort = Number(process.env.E2E_PORT ?? 3200);
export const GOOGLE_MOCK_PORT = Number(process.env.GOOGLE_MOCK_PORT ?? appPort + 99);
export const GOOGLE_MOCK_URL = `http://localhost:${GOOGLE_MOCK_PORT}`;
export const CRON_SECRET = "e2e-cron-secret";

/**
 * The server token for syncing linked accounts. The local Supabase (CI) has the hash of this one in
 * supabase/seed.sql; against your own project, set TRAVEL_SYNC_TOKEN to one whose hash it has.
 */
export const TRAVEL_SYNC_TOKEN = process.env.TRAVEL_SYNC_TOKEN ?? (isLocalSupabase ? "local-travel-sync-token" : "");

export const googleEnv: Record<string, string> = {
  GOOGLE_MOCK_URL,
  GOOGLE_CLIENT_ID: "e2e-client",
  GOOGLE_CLIENT_SECRET: "e2e-secret",
  // 32 bytes, base64: a key for the test tokens only.
  GMAIL_TOKEN_KEY: Buffer.from("e2e-only-key-e2e-only-key-e2e-on").toString("base64"),
  CRON_SECRET,
  ...(TRAVEL_SYNC_TOKEN ? { TRAVEL_SYNC_TOKEN } : {}),
};
