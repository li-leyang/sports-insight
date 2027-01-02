# Operations

Day-to-day operations (schedules, workflows, sync cadence, allowed emails, token rotation) are in the [README](../README.md#operations).
This page has the one-time setup and the longer procedures.

## Supabase

1. Create a project at [supabase.com](https://supabase.com/dashboard), in AWS `us-west-2` to sit next to the Vercel functions in `pdx1`.
2. In **SQL Editor**, run each file in `supabase/migrations/` in order; later, run each new file once (see [Migrations](#migrations)).
3. Add allowed emails to `public.allowed_emails` (see the README); the database refuses accounts for any other email.
4. In **Authentication → URL Configuration**, set **Site URL** to the site address, and add `http://localhost:3000/**` and the deployed address with `/**` to **Redirect URLs**.
5. In **Authentication → Emails**, paste each template from `supabase/templates/` (`confirm-signup.html`, `reset-password.html`, `magic-link.html`) with the subject from `supabase/config.toml`.
   The confirmation and reset links carry a one-time token, so they work on any device.
   The site signs in with a password only, and Supabase can't turn one-time sign-in links off on their own, so the **Magic link** template (`magic-link.html`) carries no link or code; the link landing route (`/auth/callback`) refuses sign-in links as well.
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

1. Create the project with `npx vercel link`.
   The Release workflow is the only thing that deploys production.
   If the project's Git integration is connected (**Project Settings → Git**), it builds previews for pull requests, and `vercel.json` (`git.deploymentEnabled.main: false`) keeps it from deploying `main` to production behind the Release workflow's migration check.
2. Add the environment variables from the [README](../README.md#environment-variables) for Production.
3. Add the Vercel address to Supabase's **Site URL** and **Redirect URLs**.
4. Create a token at [vercel.com/account/tokens](https://vercel.com/account/tokens), and add the repository secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` (`orgId` and `projectId` from the gitignored `.vercel/project.json`).
   Until all three exist, releases are tagged but not deployed.

Schedules: `vercel.json` has the single `tick` schedule, described in the [README](../README.md#vercel-schedule).
If Schedules isn't available, set the repository variable `BRIEF_SCHEDULE_FALLBACK` to `true` with the secrets `BRIEF_SITE_URL` and `CRON_SECRET`, and [brief-schedule.yml](../.github/workflows/brief-schedule.yml) calls the brief's routes and `/api/live-windows` instead.

## Workflow dispatch

GitHub starts scheduled workflows late, or skips them, when its runners are busy: the Takes run once went five hours without starting.
So the site's schedule starts the Takes and Datasets workflows itself, through GitHub's [workflow_dispatch API](https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event) (`src/features/schedule/dispatch.ts`, the tick's `dispatch` job).

- Takes: hourly, on the first tick at or after :35.
- Datasets: daily on the first tick at or after 10:30 UTC with `daily`, and on Mondays at or after 11:30 UTC with `weekly`.
- Each dispatch is a run in `brief_runs` (`dispatch-takes`, `dispatch-datasets`, `dispatch-weekly`): its last success says whether the latest slot was dispatched, so an early or late tick never dispatches a slot twice, and its lock keeps two ticks at once from both dispatching.
- A slot that was missed (GitHub down, no token yet, the first run) is made up once on the next tick, not once per missed slot.
- A refused or failed call (bad token, rate limit, GitHub down) is recorded with GitHub's status in the tick's answer, the logs and `brief_runs.detail`, and tried again 10 minutes later at the earliest; it never stops the other jobs, but the tick answers 500 so the schedule's history shows it.
- Without `GITHUB_DISPATCH_TOKEN` nothing is dispatched, and the tick's `dispatch` job says `GITHUB_DISPATCH_TOKEN is not set`.

The workflows keep their `schedule:` lines as a backup, so a slot may start twice; that is harmless.
Each workflow has a concurrency group, so a second run waits for the first.
A second Takes run skips if one started under 5 minutes ago (the `takes` run lock), and otherwise only finds the episodes still waiting, so it costs no Gemini quota the first run would not have spent.
A second Datasets run of the same set only reads Wikipedia, Wikidata and ESPN again; the daily and weekly sets have their own groups, so neither cancels the other.

The token:

1. On github.com: profile picture → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Resource owner `li-leyang`, expiration one year, **Only select repositories**: `li-leyang/sports-insight`.
3. **Repository permissions** → **Actions**: **Read and write** (Metadata read-only comes with it); nothing else.
4. Add it to Vercel's Production environment as `GITHUB_DISPATCH_TOKEN` (sensitive), and redeploy.
   Only production should have it: a local or preview copy would dispatch too.
5. Renew it before it expires; until then, the tick reports `GitHub answered 401`.

## Migrations

Migrations in `supabase/migrations/` are run by hand in the Supabase **SQL Editor**, so production can be behind the code.
Code that reads a table production doesn't have yet takes the page down (`Could not find the table ... in the schema cache`), so the Release workflow won't deploy it:

- From `0032_schema_version.sql` on, every migration ends by recording its own number in `public.applied_migrations`.
- `public.schema_version()` returns the highest number recorded with none missing before it (31 before `0032`, the first to record itself); anyone may call it with the publishable key, and it returns nothing but that number.
- The code needs the highest migration number in `supabase/migrations/`, read from the file names (`scripts/lib/schema-version.mjs`), so there is no second number to keep in step.
- Before deploying, the [Release workflow](../.github/workflows/release.yml) calls `schema_version()` on production (`scripts/check-schema-version.mjs`, with the `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` repository secrets).
  When production is behind, the release is tagged but not deployed, and the run fails, so GitHub emails about it; its error names the files to run, in order.
  A production without `schema_version()` counts as 31, so the first time the error says to run `0032_schema_version.sql`.
- After running them, open the latest failed Release run and choose **Re-run failed jobs**; it deploys the commit it was started for (an older run is skipped once a later release contains it).
- A pull request that adds or changes a migration gets a warning (the CI workflow's `migrations` job) naming the files; it never fails.
  Run them before merging, or right after, so the release isn't held up.

Writing one:

1. Copy [`supabase/migration-template.sql`](../supabase/migration-template.sql) to `supabase/migrations/NNNN_what_it_adds.sql`, with the next number after the highest (the gaps, `0023` and `0028`, stay unused).
2. Make it safe to run twice, and on a database that already has rows: `create table if not exists`, `create or replace function`, `drop policy if exists` before `create policy`, `on conflict do nothing`.
3. Give every new table row level security and explicit grants, as the others do; personal tables use the `allowed owner can do everything` policy.
4. End it with the template's last line, with its own number: `insert into public.applied_migrations (version) values (NNNN) on conflict (version) do nothing;`.
   `tests/unit/schema-version.test.ts` fails when a migration from `0032` on doesn't end that way with its own number.
5. Code that reads a new table for a part of a page should still render the rest without it: see `optionalRead` in `src/lib/supabase/optional.ts`.

## Versions, releases and deploys

- The app shows its version (for example `v0.1.3`) beside the logo, and `/api/version` returns `version`, `commit` and `builtAt`, never cached.
- Major and minor are the `"version"` in `package.json`, bumped by hand in a pull request; the patch counts releases.
- On every push to main, the [Release workflow](../.github/workflows/release.yml) (`scripts/release.mjs`) tags the next free patch, publishes a GitHub Release listing the merged pull requests, deploys with `npm run deploy`, and checks that [the live version](https://sports-insight-delta.vercel.app/api/version) matches within three minutes.
- It never commits to main; reruns are safe, and a commit a later release already contains is skipped.
- It deploys only when production's database has every migration in the commit ([Migrations](#migrations)).
- Builds take the version from git (`scripts/lib/version.mjs`): a tagged commit shows its release, anything else the next one with `-dev`, and `v0.1.x-dev` without tags.
- The Vercel CLI uploads without `.git`, so `npm run deploy` passes `APP_VERSION` and `APP_COMMIT_SHA` itself.
- By hand, `npm run deploy` deploys only a clean, tagged commit; `npm run deploy -- --preview` deploys anything as a preview.

## Tests

- `npm run check` runs lint, unused code, formatting, typecheck and unit tests; `npm run test:e2e` builds the app and runs Playwright on phone and desktop.
- `npm run lint:unused` (part of `check`) runs [knip](https://knip.dev) with `knip.json`, failing on unused files, exports, types and dependencies; scripts run by hand are listed there as entries.
- The end-to-end tests run only in CI or against a throwaway local Supabase, never against the hosted project.
  They make accounts, allowlist emails and set passwords with the secret key, and the test password is public in this repository.
  With a secret key set, Playwright stops before any test runs (in its global setup, and again before any admin call) unless `NEXT_PUBLIC_SUPABASE_URL` is `localhost` or `127.0.0.1` (`tests/e2e/local-only.ts`); there is no override.
- To run them on your machine, as CI does (Docker needed):

  ```sh
  npx supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,realtime,storage-api,postgres-meta
  npx supabase status   # API_URL, PUBLISHABLE_KEY and SECRET_KEY
  export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:24321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY> SUPABASE_SECRET_KEY=<SECRET_KEY> BOX_SCORE_TOKEN=local-box-score-token
  DATASET_WRITE_TOKEN=local-dataset-token node scripts/publish-datasets.mjs data/nba-records.json data/team-records.json
  npm run test:e2e
  ```

  Variables set in the shell win over `.env.local`, so its hosted keys stay unused; `npx supabase stop` throws the database away.

- The signed-out pages are always covered; the signed-in tests sign in as `e2e@example.test`, which they add to the local allowlist.
- Every test account signs in on the sign-in page with its email and password, like a person does (`signIn` in `tests/e2e/auth.ts`); the tests create each account with that password through Supabase's admin API.
  The password comes from `E2E_PASSWORD`, with a default meant for the local Supabase only.
- The prep and password tests use their own accounts, so they never sign out the other tests.
- The prep tests never call Gemini or Claude: Playwright starts stand-in APIs (`tests/e2e/mock-ai.mjs`) and points the app at them with `GEMINI_BASE_URL` and `ANTHROPIC_BASE_URL`.
- The local Supabase is set up by `supabase/config.toml` and `supabase/seed.sql`.
- `tests/e2e/missing-table.spec.ts` renames `travel_destinations` away on the local Supabase (`supabase db query`, local only) to check that Today and the calendar still render when a migration hasn't been run; its project runs after all the others, and it renames the table back.

## Icons and the service worker

- Icons and iPhone launch screens are drawn from `src/app/icon.svg` by `npm run icons`; rerun it after changing the logo or adding a size in `src/features/pwa/splash-screens.ts`.
- The service worker (`src/features/pwa/service-worker.js`, served at `/sw.js`) is built into the route at build time, so a change to it needs a rebuild.
- It caches hashed `/_next/static` files (one cache per deploy), the offline page, ESPN images, and, for offline mode, pages kept per account in `pages-<hash of the account id>`.
- It never stores sign-in (`/auth/*`, `/login`, Supabase), API routes, server actions or `/_next/image`.
- Pages and RSC requests go to the network first (4 seconds at most), and the kept copy answers only when the network fails; the copy is marked with `data-offline-saved` on `<html>`, which shows the offline banner.
- Kept pages carry the build that saved them; once online, a saved game from another build is saved again, so an old app shell never outlives a deploy.
- What is kept is bounded: 3 saved games (each until 2 days after tip-off), 40 recently opened pages (7 days each) and 60 MB in all, oldest first.
- Signing out, the sign-in page, or another account's pages wipe the kept pages; the pure rules (routing, keys, eviction, refresh) are unit tested in `tests/unit/service-worker.test.ts`.

## Text and legal pages

- All user-facing text is in `src/i18n/messages/en.ts` and `zh.ts`; TypeScript fails the build if a Chinese string is missing.
- The privacy policy and terms (`src/features/legal/privacy.ts`, `terms.ts`) are public at `/privacy` and `/terms`; the policy describes what the code does, so change it with the code.

## Measuring page speed

`scripts/measure-latency.mjs` signs in on the sign-in page with an existing account you name in `MEASURE_EMAIL` and `MEASURE_PASSWORD` (never a test account) and loads every tab and a team, player and game page, on desktop and phone:

```sh
node scripts/measure-latency.mjs --base https://sports-insight-delta.vercel.app --label prod --runs 3 --pause 3000
node scripts/measure-latency.mjs --base http://localhost:3500 --label local --runs 5 --nav
```

- It records TTFB, FCP, LCP, load, "content ready" (no skeleton left), CLS and bytes; the phone runs on "Fast 4G" with a 4x slower CPU (`--phone-throttle none` turns that off).
- Each page loads once cold, then `--runs` more times, keeping the median; `--nav` also times client-side navigation from Today.
- Results go to `/tmp/perf/<label>.json`; `--viewports`, `--cold-viewport` and `--routes` narrow a run, and `--table <file>` and `--compare <before> <after>` print Markdown tables.
- Vercel's firewall answers a quick series of loads with a 403 checkpoint, so space production runs with `--pause <ms>`; behind a proxy, set `HTTPS_PROXY`.
- To see the server's fetches per page, start a production build with `NODE_OPTIONS="--import ./scripts/lib/fetch-log.mjs" FETCH_LOG=/tmp/perf/fetches.jsonl npx next start --port 3500` and pass `--fetch-log /tmp/perf/fetches.jsonl` to the run; only host and path are logged.
