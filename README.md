# NBA Journalist Insight

**All-in-one platform for NBA reporters** (NBA 记者一站式平台): a private desk for an on-camera sports journalist, in English and Chinese.
It brings game prep and life on the road together: a daily news brief, stats and bios, contracts and salaries, a calendar of covered games, trips with flights, hotels and weather, and AI-written pregame prep.
It runs at [sports-insight-delta.vercel.app](https://sports-insight-delta.vercel.app), behind sign-in for invited emails only.

## Features

- **Today**: a daily brief of top stories, injuries, trades and signings with insider labels (Official, Reported by Shams, Per Marc Stein, Rumor), commentator takes, last night's best and tonight's games.
- **Calendar and Trips**: covered games with travel days and weather, and flights and hotels imported from Gmail booking emails.
- **Prep**: an AI pregame prep (research brief, monologue, interview questions) for the next game, with an archive of finished games' preps.
- **Players and Teams**: search in English or Chinese, season and advanced stats, honors, coaches, owners, nicknames and former players.
- **Rankings**: sortable, filterable tables of every team and player this season.
- **Records**: all-time player and team records, with active players' totals live.
- **Salaries**: team payrolls and player salaries for the last five seasons.
- **Transactions**: the league's moves grouped by day, with trades shown team by team.
- **Trending**: NBA stories on Chinese and US hot lists.
- **Notifications**: a morning brief and breaking news by Web Push, per device.
- **PWA**: installs to the home screen, with an update prompt and an offline mode that keeps her next game (prep, post-game, rosters, players, Today) on the phone.

The full user guide is in [docs/features.md](docs/features.md).

## Quick start

Prerequisites: Node.js 24 or newer, and a [Supabase](https://supabase.com) project (the free tier is enough, set up as in [docs/operations.md](docs/operations.md#supabase)).

```sh
npm ci
cp .env.example .env.local   # then fill in at least the Supabase values
npm run dev                  # http://localhost:3000
npm run check                # lint, unused code (knip), formatting, typecheck, unit tests
npm run test:e2e             # builds the app, runs Playwright on phone and desktop
```

Set `E2E_PORT` to run the end-to-end tests on a port other than 3200.
The end-to-end tests run only in CI or against a local Supabase (`npx supabase start`), never the hosted project; with a secret key for any other Supabase they stop before any test runs.
They never call Gemini or Claude; see [docs/operations.md](docs/operations.md#tests) for running them locally.

### Environment variables

Only the Supabase values are required; a feature whose variables are missing is hidden or skipped.

| Name                                                                 | Where it is set                    | What it is for                                                                                         |
| -------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`   | .env.local, Vercel, GitHub secrets | The Supabase project; every page is behind sign-in                                                     |
| `NEXT_PUBLIC_SITE_URL`                                               | .env.local, Vercel                 | Site address for the links in confirmation and reset emails                                            |
| `SUPABASE_SECRET_KEY`                                                | your shell, local Supabase only    | Lets the end-to-end tests create test users on a local Supabase; never the hosted key, never on Vercel |
| `BOX_SCORE_TOKEN`                                                    | .env.local, Vercel                 | Saves fetched box scores in Supabase                                                                   |
| `BRIEF_WRITE_TOKEN`                                                  | .env.local, Vercel, GitHub secrets | Writes Today's brief, commentator takes and push state                                                 |
| `CRON_SECRET`                                                        | Vercel, GitHub secrets             | Bearer token the scheduled routes require                                                              |
| `DATASET_WRITE_TOKEN`                                                | .env.local, GitHub secrets         | Stores refreshed data files in the `datasets` table                                                    |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                           | .env.local, Vercel                 | Gmail OAuth for the travel import                                                                      |
| `GMAIL_TOKEN_KEY`                                                    | .env.local, Vercel                 | Encrypts stored Gmail refresh tokens                                                                   |
| `TRAVEL_SYNC_TOKEN`                                                  | .env.local, Vercel                 | Lets the app call the Gmail sync's database functions                                                  |
| `GEMINI_API_KEY`                                                     | .env.local, Vercel, GitHub secrets | Prep, post-game, Trade take cards and commentator takes (free tier)                                    |
| `ANTHROPIC_API_KEY`                                                  | .env.local, Vercel                 | Pregame prep with Claude                                                                               |
| `PREP_MODEL_PROVIDER`, `PREP_*_MODEL`                                | .env.local, Vercel                 | Which provider and models write the prep ([docs/prep.md](docs/prep.md))                                |
| `PREP_CHECK_MODELS`, `PREP_SEARCH_MODEL`                             | .env.local, Vercel                 | The prep's fact check: its models, and Google Search ([docs/prep.md](docs/prep.md))                    |
| `POSTGAME_*_MODEL`                                                   | .env.local, Vercel                 | Post-game interview models ([docs/postgame.md](docs/postgame.md))                                      |
| `LIVE_WINDOW_BEFORE_MINUTES`, `LIVE_WINDOW_AFTER_MINUTES`            | .env.local, Vercel                 | When background Gemini jobs pause around a covered game (30 and 120)                                   |
| `ESPN_LIVE_BASE_URL`                                                 | Tests only                         | The live game's source; the E2E tests point it at their stand-in                                       |
| `ESPN_ATHLETES_BASE_URL`                                             | Tests only                         | Players' numbers; the E2E tests point it at their stand-in for made-up players                         |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | .env.local, Vercel                 | Web Push keys and contact address                                                                      |
| `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`                           | .env.local, Vercel                 | r/nba on Trending                                                                                      |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`                 | GitHub secrets                     | Deploys each release from the Release workflow                                                         |
| `BRIEF_SITE_URL`                                                     | GitHub secrets                     | Site address for the fallback brief schedule                                                           |
| `GITHUB_DISPATCH_TOKEN`                                              | Vercel (Production)                | Lets the tick start the Takes and Datasets workflows                                                   |
| `HTTPS_PROXY`                                                        | Shell                              | Proxy for the scripts and the latency measurement                                                      |

The takes job also reads optional repository variables such as `TAKES_PER_RUN` (see [docs/brief.md](docs/brief.md#commentator-takes)).

## Architecture

[Next.js](https://nextjs.org) 16 (App Router, cache components) with TypeScript and [Tailwind CSS](https://tailwindcss.com) 4.
[Supabase](https://supabase.com) (Postgres with row-level security) holds sign-in and personal data.
It is hosted on [Vercel](https://vercel.com) Hobby in `pdx1`, next to the Supabase project in AWS `us-west-2`; if one moves, move the other.

```
src/app/[locale]/      pages (en and zh); each page only composes feature components
src/app/api/           route handlers: scheduled jobs, prep streaming, Gmail OAuth, version
src/features/<name>/   one folder per feature: api.ts (server data), actions.ts (saves), components/
src/lib/               adapters (espn, open-meteo, nws, feeds, supabase, gemini, anthropic) and shared helpers
src/i18n/              languages, English and Chinese strings (messages/en.ts, zh.ts), name translations
scripts/               sync scripts, dataset publishing, release and deploy, icons, latency measurement
data/                  curated and generated data files (Chinese names, honors, records, salaries, ...)
supabase/migrations/   database schema, applied by hand in order
tests/unit, tests/e2e  Vitest and Playwright
```

Data sources:

- NBA data: ESPN's unofficial public JSON endpoints, validated with [zod](https://zod.dev); all access is in `src/lib/espn`.
- Reference data: Wikipedia, Wikidata, ESPN and Basketball-Reference, through the sync scripts into `data/`.
- Today's brief: ESPN, The Athletic, Hoops Rumors, RealGM, CBS Sports and Yahoo Sports feeds, plus podcasts and YouTube ([docs/brief.md](docs/brief.md)).
- Weather: [Open-Meteo](https://open-meteo.com) forecasts and the National Weather Service's alerts.
- AI: Gemini on its free tier, and optionally Claude, for prep, Trade take cards and commentator takes.

Caching and freshness:

- ESPN reads are cached on the server; the slowest tables (league stats, profiles, records, salaries) are in the shared remote cache and kept warm by the schedule's cache warming.
- Box scores are fetched from ESPN once and kept in Supabase, so a page only fetches the games played since.
- Generated data files are refreshed into the `datasets` table without a deploy; pages read the newer of that copy and the committed file.
- Every data card says when its source was read, in amber when it is late or its last refresh failed.

Details in [docs/data.md](docs/data.md).

## Operations

One-time setup of Supabase, Gmail, Vercel and releases is in [docs/operations.md](docs/operations.md).

### Vercel schedule

`vercel.json` has one schedule, `tick`: `POST /api/tick` every 15 minutes (`*/15 * * * *`) with `Authorization: Bearer <CRON_SECRET>`.
That is about 2,976 runs a month, inside Vercel Hobby's [5,000 schedule runs per billing period](https://vercel.com/docs/schedules/limits) (manual runs count too; over the limit, Vercel skips every scheduled run until the next period).
Each tick (`src/features/schedule`) runs the jobs that are due side by side, each within its own budget, so one failing or timing out never stops the others (the live windows are described in [docs/brief.md](docs/brief.md#live-windows)):

| Job                                   | When                                                 | Budget |
| ------------------------------------- | ---------------------------------------------------- | ------ |
| Gmail sync (`/api/travel/gmail/sync`) | Every tick                                           | 60 s   |
| Brief news (`/api/brief/news`)        | Every tick                                           | 120 s  |
| Brief media (`/api/brief/media`)      | Once its last success in `brief_runs` is 50 min old  | 120 s  |
| Cache warming (`/api/warm`)           | Ticks in the quarter hours from :00 and :30          | 120 s  |
| Live windows (`/api/live-windows`)    | Every tick                                           | 60 s   |
| Workflow dispatch (Takes, Datasets)   | Every tick; each workflow on its first tick per slot | 30 s   |

Hobby may start a run anywhere in its 15 minutes, so nothing depends on the exact minute.
The tick logs each job's outcome and answers 500 when any failed, so the schedule's history shows it.
Each job's own route stays for manual runs and the GitHub Actions fallback; a new scheduled job belongs in the tick, not in a new `vercel.json` entry.

### GitHub Actions workflows

| Workflow                                   | When                               | What it does                                                                        |
| ------------------------------------------ | ---------------------------------- | ----------------------------------------------------------------------------------- |
| [CI](.github/workflows/ci.yml)             | Pull requests and pushes to main   | Lint, unused code, formatting, typecheck, unit tests, and E2E on a local Supabase   |
| [Release](.github/workflows/release.yml)   | Pushes to main                     | Tags the next patch release, publishes it, deploys it to Vercel and checks the site |
| [Datasets](.github/workflows/datasets.yml) | Daily 10:30 UTC, Mondays 11:30 UTC | Reruns the sync scripts and stores the files in the `datasets` table                |
| [Takes](.github/workflows/takes.yml)       | Hourly at :35                      | Has Gemini digest new podcast episodes, except while a covered game is on           |

The tick starts Datasets and Takes itself through `workflow_dispatch` (`GITHUB_DISPATCH_TOKEN`), since GitHub's own schedule often starts late or not at all; their `schedule:` lines stay as a backup.
See [docs/operations.md](docs/operations.md#workflow-dispatch).
| [Brief schedule](.github/workflows/brief-schedule.yml) | Every 15 minutes, when enabled | Fallback for Vercel Schedules: calls the brief's routes (`BRIEF_SCHEDULE_FALLBACK`) |

### Sync scripts

Generated files under `data/` are only changed by their scripts; sources and checks are in [docs/data.md](docs/data.md).

| Script                                                                            | Cadence                                                      |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `sync:records`, `sync:team-records`                                               | Daily, by the Datasets workflow                              |
| `sync:honors`, `sync:history`, `sync:coaches`, `sync:owners`, `sync:transactions` | Weekly, by the Datasets workflow                             |
| `sync:names`, `sync:countries`, `sync:social`                                     | By hand, at the start of a season and after trades           |
| `sync:all-time`                                                                   | By hand, at the start of a season (about an hour when cold)  |
| `sync:salaries`                                                                   | By hand from a home connection, weekly in season and in July |
| `sync:contracts`                                                                  | By hand, weekly in season and after trades                   |

Salaries are synced by hand because ESPN sends GitHub's runners an empty salaries page.
Run `npm run sync:salaries` from a home connection, then `node scripts/publish-datasets.mjs data/salaries/*.json` with `DATASET_WRITE_TOKEN` in `.env.local`.
`data/cap-levels.json`, `data/nicknames.json`, `data/nba-key-dates.json`, `data/team-records-chosen.json` and the `*-ai.json` name files are edited by hand.

### Migrations

Migrations in `supabase/migrations/` are applied by hand: paste each new file into the Supabase **SQL Editor** and run it, in order.
CI applies all of them to a throwaway local Supabase on every pull request.
The Release workflow doesn't deploy a change until production has run its migrations, and its failed run says which files to run; see [Migrations](docs/operations.md#migrations).

### Adding allowed emails

Only emails in `public.allowed_emails` can create an account or sign in; add one in the **SQL Editor**:

```sql
insert into public.allowed_emails (email) values ('name@example.com');
```

Delete the row to remove someone; they lose access at once, even on a device that is still signed in.
Sign-in is by email and password only: a new person taps **Create account** and picks a password, and anyone without one (an account from before passwords) sets it with **Forgot password?**.

### Rotating tokens

Write tokens are kept in the database only as SHA-256 hashes.
To rotate one, generate a new token (`openssl rand -hex 32`), insert its hash, update it where it is set, redeploy, then delete the old row:

```sql
insert into private.brief_writers (token_sha256)
values (encode(sha256(convert_to('<the token>', 'UTF8')), 'hex'));
```

| Token                 | Hash table                    | Set in                     |
| --------------------- | ----------------------------- | -------------------------- |
| `BOX_SCORE_TOKEN`     | `private.box_score_writers`   | .env.local, Vercel         |
| `BRIEF_WRITE_TOKEN`   | `private.brief_writers`       | .env.local, Vercel, GitHub |
| `TRAVEL_SYNC_TOKEN`   | `private.travel_sync_writers` | .env.local, Vercel         |
| `DATASET_WRITE_TOKEN` | `private.dataset_writers`     | .env.local, GitHub         |

Other secrets:

- `CRON_SECRET`: change it on Vercel and in the GitHub secrets together.
- `GMAIL_TOKEN_KEY`: a new key makes the stored Gmail links unreadable, so everyone connects Gmail again.
- VAPID keys: new keys mean every device turns notifications on again.
- `VERCEL_TOKEN`: create a new one at [vercel.com/account/tokens](https://vercel.com/account/tokens) and update the GitHub secret; the Release workflow fails with a clear error when the old one is rejected.
