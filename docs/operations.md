# Operations

Day-to-day operations (schedules, workflows, sync cadence, allowed emails, token rotation) are in the [README](../README.md#operations).
This page has the one-time setup and the longer procedures.

## Supabase

1. Create a project at [supabase.com](https://supabase.com/dashboard), in AWS `us-west-2` to sit next to the Vercel functions in `pdx1`.
2. In **SQL Editor**, run each file in `supabase/migrations/` in order; later, run each new file once.
3. Add allowed emails to `public.allowed_emails` (see the README); the database refuses accounts for any other email.
4. In **Authentication → URL Configuration**, set **Site URL** to the site address, and add `http://localhost:3000/**` and the deployed address with `/**` to **Redirect URLs**.
5. In **Authentication → Emails**, paste each template from `supabase/templates/` (`magic-link.html`, `confirm-signup.html`, `reset-password.html`) with the subject from `supabase/config.toml`; their links carry a one-time token, so they work on any device.
6. In **Authentication → Emails → SMTP Settings**, turn on custom SMTP, since the built-in sender only delivers to the team's own addresses; with Gmail, use `smtp.gmail.com`, port `465` and an [app password](https://myaccount.google.com/apppasswords).
7. In **Authentication → Sign In / Providers → Email**, keep **Confirm email** on and set the minimum password length to 8.
8. Copy the **Project URL** and **publishable key** from **Project Settings → API Keys** into `.env.local`, Vercel and the GitHub secrets.
9. Create the write tokens (`BOX_SCORE_TOKEN`, `BRIEF_WRITE_TOKEN`, `TRAVEL_SYNC_TOKEN`, `DATASET_WRITE_TOKEN`) and insert their hashes as in [Rotating tokens](../README.md#rotating-tokens).
10. Run the Datasets workflow by hand (**Actions → Datasets → Run workflow**, `daily`, then `weekly`) to fill the `datasets` table.

## Gmail

1. In the [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Gmail API**.
2. In **Google Auth Platform → Branding**, choose **External**; link the home page `https://<site>/en/login`, the privacy policy `https://<site>/privacy` and the terms `https://<site>/terms`.
3. In **Data Access**, add the scope `https://www.googleapis.com/auth/gmail.readonly`.
4. In **Clients**, create a **Web application** OAuth client with the redirect URI `https://<site>/api/travel/gmail/callback` (and `http://localhost:3000/api/travel/gmail/callback` for local use).
5. In **Audience**, tap **Publish app**: in Testing, Google expires grants after 7 days.
   The app stays unverified, so each person sees a one-time "Google hasn't verified this app" screen, and up to 100 people can link it.
6. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GMAIL_TOKEN_KEY` (`openssl rand -base64 32`), `TRAVEL_SYNC_TOKEN` and `CRON_SECRET` in `.env.local` and on Vercel, and redeploy.

## Vercel

1. Create the project with `npx vercel link`, and keep its Git integration disconnected (**Project Settings → Git**), since the Release workflow deploys.
2. Add the environment variables from the [README](../README.md#environment-variables) for Production.
3. Add the Vercel address to Supabase's **Site URL** and **Redirect URLs**.
4. Create a token at [vercel.com/account/tokens](https://vercel.com/account/tokens), and add the repository secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` (`orgId` and `projectId` from the gitignored `.vercel/project.json`).
   Until all three exist, releases are tagged but not deployed.

Schedules: Vercel Hobby allows 5,000 schedule runs per billing period; the four schedules in `vercel.json` come to about 8,200 a month, which is why they are being folded into one `/api/tick` every 15 minutes.
If Schedules isn't available, set the repository variable `BRIEF_SCHEDULE_FALLBACK` to `true` with the secrets `BRIEF_SITE_URL` and `CRON_SECRET`, and [brief-schedule.yml](../.github/workflows/brief-schedule.yml) calls the brief's routes instead.

## Versions, releases and deploys

- The app shows its version (for example `v0.1.3`) beside the logo, and `/api/version` returns `version`, `commit` and `builtAt`, never cached.
- Major and minor are the `"version"` in `package.json`, bumped by hand in a pull request; the patch counts releases.
- On every push to main, the [Release workflow](../.github/workflows/release.yml) (`scripts/release.mjs`) tags the next free patch, publishes a GitHub Release listing the merged pull requests, deploys with `npm run deploy`, and checks that [the live version](https://sports-insight-delta.vercel.app/api/version) matches within three minutes.
- It never commits to main; reruns are safe, and a commit a later release already contains is skipped.
- Builds take the version from git (`scripts/lib/version.mjs`): a tagged commit shows its release, anything else the next one with `-dev`, and `v0.1.x-dev` without tags.
- The Vercel CLI uploads without `.git`, so `npm run deploy` passes `APP_VERSION` and `APP_COMMIT_SHA` itself.
- By hand, `npm run deploy` deploys only a clean, tagged commit; `npm run deploy -- --preview` deploys anything as a preview.

## Tests

- `npm run check` runs lint, unused code, formatting, typecheck and unit tests; `npm run test:e2e` builds the app and runs Playwright on phone and desktop.
- `npm run lint:unused` (part of `check`) runs [knip](https://knip.dev) with `knip.json`, failing on unused files, exports, types and dependencies; scripts run by hand are listed there as entries.
- The signed-out pages are always covered; the signed-in tests need `SUPABASE_SECRET_KEY` and sign in as `e2e@example.test`, which they add to the allowlist.
- The prep and password tests use their own accounts, so they never sign out the other tests.
- The prep tests never call Gemini or Claude: Playwright starts stand-in APIs (`tests/e2e/mock-ai.mjs`) and points the app at them with `GEMINI_BASE_URL` and `ANTHROPIC_BASE_URL`.
- CI runs both against a throwaway local Supabase (`supabase/config.toml`, `supabase/seed.sql`).

## Icons and the service worker

- Icons and iPhone launch screens are drawn from `src/app/icon.svg` by `npm run icons`; rerun it after changing the logo or adding a size in `src/features/pwa/splash-screens.ts`.
- The service worker (`src/features/pwa/service-worker.js`, served at `/sw.js`) never stores pages, data or sign-in; it caches only hashed `/_next/static` files and the offline page.

## Text and legal pages

- All user-facing text is in `src/i18n/messages/en.ts` and `zh.ts`; TypeScript fails the build if a Chinese string is missing.
- The privacy policy and terms (`src/features/legal/privacy.ts`, `terms.ts`) are public at `/privacy` and `/terms`; the policy describes what the code does, so change it with the code.

## Measuring page speed

`scripts/measure-latency.mjs` signs in as the e2e user (so it needs `SUPABASE_SECRET_KEY`) and loads every tab and a team, player and game page, on desktop and phone:

```sh
node scripts/measure-latency.mjs --base https://sports-insight-delta.vercel.app --label prod --runs 3 --pause 3000
node scripts/measure-latency.mjs --base http://localhost:3500 --label local --runs 5 --nav
```

- It records TTFB, FCP, LCP, load, "content ready" (no skeleton left), CLS and bytes; the phone runs on "Fast 4G" with a 4x slower CPU (`--phone-throttle none` turns that off).
- Each page loads once cold, then `--runs` more times, keeping the median; `--nav` also times client-side navigation from Today.
- Results go to `/tmp/perf/<label>.json`; `--viewports`, `--cold-viewport` and `--routes` narrow a run, and `--table <file>` and `--compare <before> <after>` print Markdown tables.
- Vercel's firewall answers a quick series of loads with a 403 checkpoint, so space production runs with `--pause <ms>`; behind a proxy, set `HTTPS_PROXY`.
- To see the server's fetches per page, start a production build with `NODE_OPTIONS="--import ./scripts/lib/fetch-log.mjs" FETCH_LOG=/tmp/perf/fetches.jsonl npx next start --port 3500` and pass `--fetch-log /tmp/perf/fetches.jsonl` to the run; only host and path are logged.
