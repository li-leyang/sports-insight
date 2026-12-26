# Sports Insight

A simple, good-looking NBA desk for an on-camera sports journalist.
It brings together game prep and life on the road: player and team stats, bios and contracts, a calendar of games, interviews and travel, trips with flights, hotels and weather, and quick links to her social accounts.
It opens in English, and one tap on **中文** switches everything to Chinese.

## Using it (for the journalist)

- **Today** shows your next game with a countdown, the weather at the arena, today's flight and hotel, what's coming up, and tonight's games around the league.
- **Players & Teams** lets you search any player or team in English or Chinese, for example `Curry` or `勇士`.
  A player page has this season's numbers, the last five games, the latest injury or scouting note, salary and years left, news and awards.
- **Calendar** shows the games of the teams you cover plus your own plans.
  Tap a day, then **Add** to save an interview, travel day, NBA key day (trade deadline, All-Star and so on) or a personal event.
  Tap **My teams** to choose which teams' games appear.
- **Trips** keeps each trip's flights (with confirmation code and a flight tracker link) and hotels (with a map link), plus the weather for the trip city.
- **Social** has one card each for Rednote, Instagram, Weibo and TikTok.
  Tap the pencil to add your handle, profile link and follower count, then **Open** jumps straight to your profile.

Sign in once with your email (no password): you get a link, open it on the same device, and you stay signed in.
Everything you add syncs between your phone and laptop.

## How it works

| Part                      | Choice                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| App                       | [Next.js](https://nextjs.org) 16 (App Router, cache components) with TypeScript                  |
| Styling                   | [Tailwind CSS](https://tailwindcss.com) 4, [lucide](https://lucide.dev) icons                    |
| NBA data                  | ESPN's public JSON endpoints, validated with [zod](https://zod.dev) and cached on the server     |
| Weather                   | [Open-Meteo](https://open-meteo.com) (free, no key)                                              |
| Sign-in and personal data | [Supabase](https://supabase.com) free tier (Postgres with row-level security, email magic links) |
| Hosting                   | [Vercel](https://vercel.com) Hobby (free)                                                        |

ESPN's endpoints are unofficial.
All ESPN access lives in `src/lib/espn`, so if they change, only that folder needs updating.
The saved responses in `tests/fixtures/espn` catch shape changes in tests.

### Code layout

```
src/
  app/[locale]/        pages (en and zh); each page only composes feature components
  features/<name>/     one folder per feature: api.ts (server data), actions.ts (saves), components/
  lib/espn/            ESPN adapter: schemas, mappers to domain types, cached client
  lib/open-meteo/      weather adapter
  lib/supabase/        Supabase clients and table types
  lib/nba/types.ts     NBA domain types shared by features
  i18n/                language config, English and Chinese strings, name translations
data/                  curated data: arena locations and Chinese team and player names
supabase/migrations/   database schema
tests/unit/            Vitest tests for mappers and calendar logic
tests/e2e/             Playwright tests on phone and desktop
```

To add or change text, edit `src/i18n/messages/en.ts` and `zh.ts`.
TypeScript fails the build if a Chinese string is missing.
To add a Chinese player name, add it to `data/players-zh.json`.

## Setup

Requires Node.js 24 or newer.

```sh
npm install
cp .env.example .env.local   # then fill in the Supabase values
npm run dev                  # http://localhost:3000
```

The NBA pages work without Supabase.
For sign-in, calendar, trips and social:

1. Create a free project at [supabase.com](https://supabase.com/dashboard).
2. In **SQL Editor**, run the contents of `supabase/migrations/0001_personal_data.sql`.
3. In **Authentication → URL Configuration**, set **Site URL** to your site address.
   Add `http://localhost:3000/**` and your deployed address followed by `/**` to **Redirect URLs**.
4. Copy the **Project URL** and the **publishable key** from **Project Settings → API Keys** into `.env.local`.

## Checks

```sh
npm run check      # lint, formatting, typecheck, unit tests
npm run test:e2e   # builds the app and runs Playwright on phone and desktop
```

CI runs both on every pull request.
