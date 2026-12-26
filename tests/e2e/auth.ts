/** Shared by the Playwright config and the sign-in setup. */
import { existsSync } from "node:fs";

// Next.js reads .env.local for the app; read it here too so the tests see the same Supabase project.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export const E2E_EMAIL = "e2e@example.test";
export const STORAGE_STATE = "playwright/.auth/user.json";
/** Signed-in tests run only when a Supabase project (local in CI, or your own) and its secret key are set. */
export const canSignIn = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
