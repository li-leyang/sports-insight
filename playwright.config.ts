import { defineConfig, devices, type Project } from "@playwright/test";
import { canSignIn, mockAiPort, STORAGE_STATE } from "./tests/e2e/auth";
import { GOOGLE_MOCK_PORT, GOOGLE_MOCK_URL, googleEnv } from "./tests/e2e/google";

/** A made-up VAPID public key; its private half was thrown away. */
const E2E_VAPID_PUBLIC_KEY = "BMpLF0Ahgu4Y0j7-Trrd9hM6mWIOBaSNQ23IrfY6d-gFIql_vmlGH6Dl0tYVaA3rRwii4W0gu-Bfuw0568SOQfk";

const port = Number(process.env.E2E_PORT ?? 3200);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;
// Route the browser through an HTTP proxy when the machine requires one (for example a sandbox).
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" } : undefined;

const devicesUnderTest = {
  phone: { ...devices["iPhone 15"], browserName: "chromium" as const },
  desktop: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
};

/** Signed-out tests always run; signed-in ones need a Supabase project to sign in to (see tests/e2e/auth.ts). */
const projects: Project[] = Object.entries(devicesUnderTest).flatMap(([name, use]) => [
  { name: `${name} signed out`, use, testMatch: /(signed-out|pwa)\.spec\.ts/ },
  ...(canSignIn
    ? [
        {
          name,
          use: { ...use, storageState: STORAGE_STATE },
          // One writer for the shared test account's imported trips: travel-import runs on desktop only.
          testMatch:
            name === "desktop"
              ? /(app|brief|trends|calendar-plan|travel-import)\.spec\.ts/
              : /(app|brief|trends|calendar-plan)\.spec\.ts/,
          dependencies: ["sign in"],
        },
        { name: `${name} password`, use, testMatch: /password\.spec\.ts/ },
        // The Prep tab has its own accounts too, so it runs beside the prep tests.
        { name: `${name} prep`, use, testMatch: /prep(-tab)?\.spec\.ts/ },
        // Post-game interviews: their own account per device, and a scripted live game per device; with them the
        // other tests that script ESPN through the stand-in (milestones, a slow Today).
        { name: `${name} postgame`, use, testMatch: /(postgame|milestones|today-slow)\.spec\.ts/ },
        // Its own account per device, like prep: its devices and settings are its own.
        { name: `${name} push`, use, testMatch: /push\.spec\.ts/ },
        // Her player notes: an account of their own per worker (own-account.ts), and a second one for the checks
        // that nobody else can read them.
        { name: `${name} notes`, use, testMatch: /player-notes\.spec\.ts/ },
        // Offline mode: its own accounts per device, since signing out and in is part of it.
        { name: `${name} offline`, use, testMatch: /offline\.spec\.ts/ },
      ]
    : []),
]);
if (canSignIn) {
  // Every signed-in project starts after the sign-in setup, so its teardown runs once they have all finished,
  // passed or not: tests/e2e/missing-table.spec.ts renames a table away for a moment, with no other test running.
  for (const p of projects) if (!p.name?.endsWith("signed out")) p.dependencies = ["sign in"];
  projects.unshift({ name: "sign in", testMatch: /auth\.setup\.ts/, teardown: "missing table" });
  projects.push({ name: "missing table", use: devicesUnderTest.desktop, testMatch: /missing-table\.spec\.ts/ });
}

export default defineConfig({
  testDir: "tests/e2e",
  // Stops the run before anything starts unless a secret key belongs to a local Supabase (local-only.ts).
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Every test that didn't run is listed at the end with why (tests/e2e/skipped-reporter.ts).
  reporter: process.env.CI
    ? [["github"], ["./tests/e2e/skipped-reporter.ts"], ["html", { open: "never" }]]
    : [["list"], ["./tests/e2e/skipped-reporter.ts"]],
  use: { baseURL, trace: "retain-on-failure", proxy },
  // The pages render on the server from ESPN's live API: with every worker busy, a page or a router.refresh()
  // can take more than the default 5 seconds.
  expect: { timeout: 10_000 },
  projects,
  webServer: [
    // Google's OAuth and Gmail APIs, faked (the Gmail link tests).
    {
      command: `node tests/e2e/google-mock.mjs ${GOOGLE_MOCK_PORT}`,
      url: `${GOOGLE_MOCK_URL}/_test/health`,
      reuseExistingServer: !process.env.CI,
    },
    ...(process.env.E2E_BASE_URL
      ? []
      : [
          // The model APIs pregame prep and post-game interviews use, and ESPN's live game, faked.
          {
            command: "node tests/e2e/mock-ai.mjs",
            url: `http://127.0.0.1:${mockAiPort}/health`,
            env: { ...(process.env as Record<string, string>), MOCK_AI_PORT: String(mockAiPort) },
            reuseExistingServer: !process.env.CI,
          },
          {
            command: `npm run build && npm run start -- --port ${port}`,
            url: `${baseURL}/en/login`,
            timeout: 300_000,
            reuseExistingServer: !process.env.CI,
            env: {
              ...(process.env as Record<string, string>),
              ...googleEnv,
              // Pregame prep talks to the stand-in, never to the real model APIs (whatever keys .env.local
              // has). Both keys are set, so it writes with the default provider, Gemini.
              GEMINI_API_KEY: "e2e-mock-key",
              GEMINI_BASE_URL: `http://127.0.0.1:${mockAiPort}`,
              ANTHROPIC_API_KEY: "e2e-mock-key",
              ANTHROPIC_BASE_URL: `http://127.0.0.1:${mockAiPort}`,
              PREP_MODEL_PROVIDER: "gemini",
              PREP_GEMINI_MODEL: "",
              PREP_GEMINI_FALLBACK_MODEL: "gemini-3.5-flash-lite",
              PREP_CLAUDE_MODEL: "",
              // Post-game interviews: the default models, and ESPN's live game from the stand-in, which plays a
              // game a test scripts (and passes every other through to ESPN).
              POSTGAME_GEMINI_MODEL: "",
              POSTGAME_GEMINI_FALLBACK_MODEL: "",
              POSTGAME_TRANSLATE_MODEL: "",
              POSTGAME_TRANSLATE_FALLBACK_MODEL: "",
              POSTGAME_TRANSCRIBE_MODEL: "",
              POSTGAME_TRANSCRIBE_FALLBACK_MODEL: "",
              ESPN_LIVE_BASE_URL: `http://127.0.0.1:${mockAiPort}/espn`,
              // Players' numbers through the stand-in too: it plays the made-up players the milestone tests
              // script, and passes every real one on to ESPN.
              ESPN_ATHLETES_BASE_URL: `http://127.0.0.1:${mockAiPort}/espn/athletes`,
              // Weather from the stand-in too: a made-up town with a storm on the way; everywhere else it sends
              // the app on to the real services.
              OPEN_METEO_FORECAST_URL: `http://127.0.0.1:${mockAiPort}/open-meteo/forecast`,
              OPEN_METEO_GEOCODE_URL: `http://127.0.0.1:${mockAiPort}/open-meteo/geocode`,
              NWS_ALERTS_URL: `http://127.0.0.1:${mockAiPort}/nws/alerts`,
              // A public key for the notification controls (tests/e2e/push.spec.ts fakes the push service); no
              // private key, so nothing is ever sent.
              NEXT_PUBLIC_VAPID_PUBLIC_KEY: E2E_VAPID_PUBLIC_KEY,
              VAPID_PRIVATE_KEY: "",
            },
          },
        ]),
  ],
});
