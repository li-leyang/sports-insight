import { defineConfig, devices, type Project } from "@playwright/test";
import { canSignIn, STORAGE_STATE } from "./tests/e2e/auth";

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
        { name, use: { ...use, storageState: STORAGE_STATE }, testMatch: /app\.spec\.ts/, dependencies: ["sign in"] },
        { name: `${name} password`, use, testMatch: /password\.spec\.ts/ },
      ]
    : []),
]);
if (canSignIn) projects.unshift({ name: "sign in", testMatch: /auth\.setup\.ts/ });

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "retain-on-failure", proxy },
  projects,
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run build && npm run start -- --port ${port}`,
        url: `${baseURL}/en/login`,
        timeout: 300_000,
        reuseExistingServer: !process.env.CI,
      },
});
