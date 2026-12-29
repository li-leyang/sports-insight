# NBA Journalist Insight

A simple, good-looking NBA desk for an on-camera sports journalist.
It brings together game prep and life on the road: player and team stats, bios and contracts, a calendar of games, interviews and travel, trips with flights, hotels and weather, and quick links to her social accounts.
It opens in English, and one tap on **中文** switches everything to Chinese.

## Using it (for the journalist)

- **Today** is a daily brief.
  At the top, **My day** has your next game with a countdown, the time in Beijing, the arena and its weather, today's flight and hotel, and what's coming up.
  Then the brief: **Top stories** (今日要点), **Commentators** (评论员观点, see below), **Injuries** (伤病: status changes first, then tonight's games), **Trades & signings** (交易与签约), **Last night's best** (昨晚最佳表现, by Game Score, with 40-point nights, triple-doubles and season highs marked), **Worth a listen** (值得一听/一看: new podcast episodes and videos, as links) and **NBA on X trends** (X 热搜里的 NBA).
  A story is one headline however many outlets have it, with the others beside it and who reported it first.
  A trade or signing is labeled by how sure it is: **Official** (官方) once ESPN's transactions list it or an outlet says the team announced it; **Reported by Shams** (Shams 报道) when Shams Charania broke it, since his reports are not rumors; **Per Marc Stein** (据 Marc Stein 报道) for anyone else credited; and **Rumor** (传闻) only when nobody is.
  A trade or signing Shams broke in the last day goes to the very top of Top stories, and keeps saying who broke it after it is official.
  A fresh big trade (Shams's or ESPN's, about a star or in three outlets) gets a short **Trade take** (交易速评): what moved, each team's grade with why, and the core risk, written once by Gemini and marked as AI opinion.
  Headlines stay in their original English with the outlet's name; ESPN's transactions and injury list read in Chinese with Chinese names.
  Stories about teams in the games you cover in the next three days go up and say **Your game**.
  Tonight's games around the league sit in the right-hand column on a laptop; on a phone they come after the brief, and move to the top while games are on.
  Each section says when it was last brought up to date and links to the fuller page (**All stories** opens **News**).
  The brief is kept up to date every 15 minutes; opening Today when it is more than five minutes old brings it up to date in the background ("Updating…", then the new time), and the ↻ button does it on demand (once a minute).
- **Commentators** (评论员观点) on Today: what Stephen A. Smith (First Take, Straight Shooter), Brian Windhorst (The Hoop Collective) and the voices of Zach Lowe's, Dunc'd On and other shows argued in their newest episodes, grouped by person, Stephen A. Smith and Brian Windhorst first.
  Each take is one or two sentences in Chinese (English in the English site), with names kept in English, the speaker's own words when they were heard again at that moment, chips for the players and teams it is about, and a ▶ button that opens the episode at that minute.
  The takes are AI summaries of the audio (Gemini), marked as such with the model and time; check the audio before you quote.
  **All takes** opens the week's takes on **News**, and a player's or team's page shows what was said about them in the last two weeks.
- **Notifications** (推送): turn them on from the card on Today or in **Profile → Notification settings**, per device.
  You get a morning brief at the time you pick (08:00 by default) with the top stories, and breaking news as it happens: official trades and signings, injuries to stars and to teams in your games in the next three days, trades and signings Shams Charania breaks (from any outlet that credits him), and scoops from Marc Stein, Jake Fischer, Chris Haynes and Brian Windhorst (via Hoops Rumors).
  Each says who has it, reads in Chinese where the brief has it in Chinese (ESPN's transactions and injury list), and opens the story when tapped.
  Each kind can be turned off; during quiet hours (00:00 to 07:00 by default) breaking news waits for the morning brief, except trades.
  A story is pushed once, and at most three breaking pushes go out in an hour.
  On iPhone and iPad they work in the installed app only (iOS 16.4 or later; see [Install the app](#install-the-app)).
- **Pregame prep** (赛前直播稿): every game has a page (the microphone button beside an upcoming game on a team page, or **Pregame broadcast prep** beside the next game in My day on Today).
  Pick the monologue length (1:00 to 5:00 in 30-second steps, or all of 1:00, 2:00, 3:00, 4:00 and 5:00 with 30-second modules marked), the scene and tone, whom the interview questions are for, and add your first-hand notes.
  An AI model (Gemini on its free tier by default, or Claude) writes a Chinese research brief with its sources, the monologue with each segment's seconds, and five English questions per interviewee with a line in Chinese on what each is after.
  It works from this site's numbers on the game and your notes, and checks the latest reports on the web when the model can search (Claude can; Gemini's free tier can't, and the prep says so).
  When either team traded or signed someone in the last two weeks, the brief has a **近期交易分析** section: what moved, a grade for each side with why, each side's motives (cap, tax and aprons, timeline, fit) and the core risks, with facts and opinion apart and numbers only from the site's data.
  It reads the trades from the brief's stories as well as ESPN's transactions, which lag a day or more, so a trade Shams reported this morning is in tonight's prep, marked as his report; the monologue and the interview questions bring it up too.
  On the free tier Google may use what you submit to improve its products and people may read it, so the form asks you to leave sensitive information out.
  It appears as it is written; each part has a **Copy** button that copies plain text.
  Links the research didn't actually find are marked **unverified**.
  Every prep is saved with the model that wrote it, so you can reopen, write again or delete it from **Earlier preps**; each person can write 5 an hour and 20 a day.
- **Players & Teams** lets you search any player or team in English or Chinese, for example `Curry` or `勇士`.
  A player page has this season's numbers, the last five games, the latest injury or scouting note, salary and years left, news and awards.
  The header shows the player's country with its flag (the country they play for internationally).
  The season numbers switch between the regular season, the playoffs and every game this season, and between the whole season and the last 3, 5, 7, 10 or 20 games, with advanced stats (TS%, eFG%, usage, rebound, assist, steal, block and turnover rates, Game Score).
  Search also finds former players, about 5,800 of them, from Michael Jordan and Kareem Abdul-Jabbar to players now in other leagues, the most famous first.
  A former player's page shows their NBA years, teams and draft, career averages and totals, every season and their awards.
  ESPN's stats begin around 1980, so earlier careers (Wilt Chamberlain, Bill Russell, Larry Bird) show the career totals from Wikipedia.
- **Rankings** (排行榜) has a table of every team and every player this season, for the regular season, the playoffs or every game, over the whole season or the last 3, 5, 7, 10 or 20 games.
  The table starts with the box score columns; **Columns** adds advanced ones (ratings, pace, TS%, usage and more) section by section, with **Select all**, **Select none** and **Default**.
  Teams also have points in the paint, fast break points and points off turnovers, and the same allowed to opponents.
  Tap a column to sort, pick any teams with **Teams**, and add number filters such as `PTS ≥ 20` with **Add filter**; players start filtered to 15 minutes a game or more.
  The table shows 20 rows a page; choose 10, 20, 50, 100 or all with **Per page**.
  Each row's ▲ or ▼ is how many places it moved on the sorted column in the last week.
  The filters are in the page address, so a filtered table can be bookmarked or shared.
  Every table says when its numbers were last updated ("Updated 5 minutes ago").
- **Records** (记录) has the NBA's all-time records, in two views.
  **Player records** has the NBA's career leaders (points, rebounds, assists, 3-pointers, steals, blocks, double- and triple-doubles, turnovers, fouls, technical and flagrant fouls) and single-game records, with active players highlighted.
  **Team records** has the NBA's team records: best and worst seasons, streaks, the largest margins in a game, half and quarter, and the most points, rebounds, assists, 3-pointers, steals, blocks, turnovers and fouls in a game, half or quarter.
  Active players' totals are live from ESPN, and the top of the page says whom they have passed this season ("Stephen Curry passed Hakeem Olajuwon, now No. 15 in points") and whom they are about to pass.
- **Transactions** (in the sidebar; on phones, from Today and team pages) is the league's feed of signings, waivers, trades, G League moves, injuries, suspensions and front-office changes, newest first, grouped by day.
  Pick a year (the last five), a month and a team, and tap tags (Signing, Release, Trade, G League, Injury, Suspension, Staff) to show only those moves; each tag says how many items it has.
  The choices are in the page address, so a view can be bookmarked or shared.
  A note with several moves ("Signed A. Waived B.") has a tag for each.
  A trade is one item even when every team in it filed its own note: the item shows what each team gets, players with their photos and positions, and picks, cash and draft considerations.
  Two teams sit next to each other (one above the other on phones); a trade of three or more teams says so ("三方交易：独行侠 · 湖人 · 爵士") and shows a column per team.
  A team's feed includes trades that ESPN files under the other team.
  The Chinese site writes the usual moves in Chinese with Chinese player and team names ("与后卫布莱克·韦斯理签下剩余赛季合同。").
  Misspelled names in ESPN's notes ("Andres Wiggins") still find the player, among those in the league that year.
  Anything unusual, and players who never played an NBA game, stay in ESPN's English.
  Every item has a "来源：ESPN原文" (Source: ESPN) link that opens ESPN's original notes, with a link to each team's transactions on ESPN, to check anything against.
  Players and teams in a note link to their pages.
  Today shows the latest moves around the league, and each team page shows its own.
- Team and player pages show what fans call them: US fans' nicknames on the English site ("Greek Freak"), Chinese fans' on the Chinese site (字母哥), and the Chinese site also gives a team's Hong Kong and Taiwan name (塞尔提克).
  Search finds them by nickname, or Hong Kong and Taiwan name, in either language.
- **Salaries** (in the sidebar) ranks every team's payroll and every player's salary for the last five seasons.
  Pick a season, switch between team payrolls and player salaries, and choose a team to see its players; the choices are in the page address.
  A team's payroll is the sum of its players' salaries (money still owed to waived players isn't included), with its highest-paid player.
  The current season follows ESPN's team rosters, so a traded player counts for his new team within hours.
  Team pages show their payroll and league rank in each of those seasons, and player pages show their league rank next to each season's salary.
  Each season links to ESPN's salary list it comes from.
- **Trending** (the flame in the top bar, and in the sidebar) shows the NBA stories on the hot lists of Hupu's NBA board, Douyin, Baidu, Toutiao, Bilibili, X (US trends), Google Trends (US) and Bluesky (and Reddit's r/nba once there is a Reddit app).
  Each entry links to the platform and is tagged with the teams and players it names, which link to their pages.
  The general lists are about everything, so only their NBA entries show; Hupu's NBA board shows its 20 most discussed threads, and r/nba its hot posts (without the game threads and daily discussions).
  When an NBA story reaches a general hot list, the flame shows how many are new and a short alert appears in the app.
  Weibo and Zhihu (sign-in only), X's own trends (paid API), Kuaishou, Xiaohongshu and Threads (no public list) aren't included; the page says so.
- A team page's recent results list the last 10 games with their record ("Last 10: 7-3"), and the current streak when it is two games or more.
- A team page also shows the coaching staff: the head coach (with their season count as an NBA head coach) and every assistant, with roles like associate head coach.
- A player page also lists the player's honors, most important first, with the years: MVP, Finals MVP, titles, All-NBA, All-Star, contests and more.
- **Calendar** holds the games you cover, picked one at a time: tap **Add games**, choose a team, then tap each game you're covering (tap again to take it off).
  Each game gets a big card on its day with both teams' logos, the local tip-off time and the city, and travel days are added for you: the day before you arrive in a city and the day after you leave.
  Work days are highlighted: game days, travel days and every day on the road in between (a home game is just its day).
  Each game card shows the tip-off in Beijing time and that day's weather; travel days show the weather too.
  Games in your home city (San Francisco unless you change it in **Profile**) need no travel, and show only game-day weather.
  Games in the same city a few days apart are one trip, so the travel days wrap the whole stay; when one city follows another, the day between is a single trip from one to the next.
  Tap a day to see its games and the trip's weather, from two days before the first game to the day after the last.
  Severe weather is flagged on the day (thunderstorms, freezing rain, heavy snow or rain, extreme heat or cold, high wind), and in the US the National Weather Service's own warnings appear too.
  Forecasts reach about two weeks ahead, so later trips say when theirs will appear.
  NBA key dates (trade deadline, All-Star, NBA Cup rounds, play-in, playoffs) are on the calendar already.
  Chinese and US holidays are shown too; untick **Chinese holidays** or **US holidays** above the calendar to hide them.
  Tap a day, then **Add** to save an interview or a personal event.
- **Glossary** explains about 170 basketball terms and common tactics, from pick-and-roll and drop coverage to TS% and the second apron, in English and Chinese.
  Search in either language (`pick`, `挡拆` or `PnR` all find the pick-and-roll), filter by category, and tap **EN + 中文** to see both explanations.
  The terms live in `src/features/glossary/terms.ts`.
- **Trips** keeps each trip's flights (with confirmation code and a flight tracker link) and hotels (with a map link), plus the weather for the trip city.
  Tap **Connect Gmail** under **From your email** and flights and hotel stays from your booking emails (American, Delta, United, Southwest, Alaska, JetBlue, Marriott, Hilton, Hyatt, IHG) are added by themselves.
  A changed booking replaces its flights, a cancellation crosses them out, and anything you edited by hand stays as you left it.
  For an email Gmail didn't bring in, tap **Add from an email** and choose the saved `.eml` file or paste the email's text.
- Every game also shows its tip-off in Beijing time, for readers in China.
  The Chinese site always shows temperatures in Celsius; the English site uses Fahrenheit.
- **Profile** (from the account menu) keeps your home city, name, phone, and United MileagePlus and Marriott Bonvoy numbers and status, and lets you set or change your password.
  The numbers then show on United flights and Marriott-brand hotels in Trips, with a copy button.
- **Social** has one card each for Rednote, Instagram, Weibo and TikTok.
  Tap the pencil to add your handle, profile link and follower count, then **Open** jumps straight to your profile.

The site is private: everything is behind sign-in, and only invited emails can create an account or sign in.
The first time, tap **Create account** and pick a password; after you confirm your email, sign in with your email and password.
**Forgot password?** emails you a link to set a new one.
You can also sign in without a password: **Email me a sign-in link** sends a link that works once, on any device.
You stay signed in on each device until you sign out.
Everything you add syncs between your phone and laptop.

### Install the app

The site installs as an app on your phone's home screen, for free, with no App Store or Play Store.
It opens full screen with its own icon, like any other app.

On iPhone or iPad:

1. Open [the site](https://sports-insight-delta.vercel.app) in Safari.
2. Tap the **Share** button (the square with an arrow), then **Add to Home Screen**, then **Add**.
3. Open **NBA Insight** from the home screen and sign in with your email and **password**.
   The installed app keeps its own sign-in, and email links open in Safari instead, so use the password here.

On Android:

1. Open [the site](https://sports-insight-delta.vercel.app) in Chrome.
2. Tap **Install** on the "Install the app" card on Today, or **Install app** in the account menu (your initial, top right).
   You can also use Chrome's menu (⋮), then **Install app** or **Add to Home screen**.
3. Long-press the icon for shortcuts to Today, Calendar and Salaries.

Updates arrive by themselves: the app always loads the live site, so every change that is deployed shows the next time you open it.
If the app was left open in the background, it notices the new version when you come back, offers **Reload**, and reloads into it on the next page you open.
Without a connection it shows a short "You're offline" page, and opens the page by itself once you are back online.

## How it works

| Part                      | Choice                                                                                                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| App                       | [Next.js](https://nextjs.org) 16 (App Router, cache components) with TypeScript                                                                                                                        |
| Styling                   | [Tailwind CSS](https://tailwindcss.com) 4, [lucide](https://lucide.dev) icons                                                                                                                          |
| NBA data                  | ESPN's public JSON endpoints, validated with [zod](https://zod.dev) and cached on the server                                                                                                           |
| Commentators' takes       | [Gemini API](https://aistudio.google.com/docs) (free tier): Gemini Helium listens, Gemini Transcribe checks, from a scheduled GitHub Actions job                                                       |
| Pregame prep              | [Gemini API](https://aistudio.google.com/docs) (free tier) through `@google/genai`, or [Claude](https://platform.claude.com/docs) (Opus 5.5) through `@anthropic-ai/sdk` with web search and web fetch |
| Weather                   | [Open-Meteo](https://open-meteo.com) (free, no key)                                                                                                                                                    |
| Sign-in and personal data | [Supabase](https://supabase.com) free tier (Postgres with row-level security, email and password or email links)                                                                                       |
| Hosting                   | [Vercel](https://vercel.com) Hobby (free)                                                                                                                                                              |

ESPN's endpoints are unofficial.
All ESPN access lives in `src/lib/espn`, so if they change, only that folder needs updating.
The saved responses in `tests/fixtures/espn` catch shape changes in tests.

The hot lists are read from each platform's public page or feed in `src/features/trending/sources.ts`, with a plain `sports-insight-trending/1.0` User-Agent and nothing about the reader.
Each list is read at most once a minute, however many people have the app open.
r/nba needs a Reddit app: with its `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET` set (see `.env.example`), it comes from Reddit's Data API, with comment counts; without, it isn't shown (Reddit answers its public feeds with 403, 404 or 429 to servers).
Finding NBA entries (`src/features/trending/match.ts` and `terms.ts`) works on names: team and player names in English and Chinese, nicknames and head coaches.
Names that are also everyday words or belong to another sport ("火箭", "Heat", "Deebo") only count next to a second NBA name or word.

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
The privacy policy and terms are longer documents, kept in `src/features/legal/privacy.ts` and `terms.ts` (both languages, same shape).
They are public at `/privacy` and `/terms` (each language at `/en/...` and `/zh/...`), signed in or out.
The privacy policy describes what the code does, so change it with the code; `tests/unit/legal.test.ts` checks the parts it can (the Gmail scope, the senders read, how long email bodies are kept).

### The installed app

The app is a Progressive Web App: `src/features/pwa` has the manifest (served in each language at `/en/manifest.webmanifest` and `/zh/manifest.webmanifest`), the install card and menu item, and the service worker.
The service worker (`service-worker.js`, served at `/sw.js` with the deploy's version) never stores pages, data or anything about sign-in.
It caches only the hashed build files under `/_next/static`, and keeps a copy of the offline page to show when there is no connection.
Icons and iPhone launch screens are drawn from `src/app/icon.svg` by `npm run icons`; rerun it after changing the logo or adding an iPhone size in `src/features/pwa/splash-screens.ts`.

### Data that is refreshed by script

These data files are generated; don't edit them by hand.

- `data/players-zh.json`: a Simplified Chinese name for every rostered player.
  Run `npm run sync:names` at the start of a season and after trades or signings.
  Names come from Chinese Wikipedia (as mainland readers see them), then Wikidata's Chinese label, then the AI translations in `data/players-zh-ai.json`.
  The script lists any player still missing; add them to `data/players-zh-ai.json` and run it again.
- `data/player-countries.json`: each player's country for the flag on their page, for everyone with an ESPN id on Wikidata.
  Run `npm run sync:countries` with `sync:names`.
  It uses the country the player represents in basketball, then their only citizenship, then the citizenship of the country they were born in; the app falls back to ESPN's citizenship.
- `data/player-honors.json`: every rostered player's NBA honors and their seasons, from the infobox of each player's English Wikipedia article.
  Run `npm run sync:honors` with `sync:names`, and after the NBA awards in May and June.
  The app also adds ESPN's live award list, so a brand-new award shows up before the next sync.
- `data/team-coaches.json`: every team's head coach and assistant coaches with Chinese names, from the footer of each team's roster template on English Wikipedia.
  Run `npm run sync:coaches` with `sync:names`, and after coaching changes.
  The app shows ESPN's head coach live, so a new hire appears right away; the script warns when ESPN and Wikipedia disagree.
  Chinese names come from Chinese Wikipedia, then Wikidata, then `data/coaches-zh-ai.json`, whose `names` fill gaps and whose `overrides` fix wrong source names.
  The script lists any coach still missing a Chinese name.
- `data/team-owners.json`: every team's owners with their stake or role and Chinese names, from the owner field of each team's infobox on English Wikipedia.
  Run `npm run sync:owners` with `sync:names`, and after an ownership change (a sale, a new partner).
  A team Wikipedia marks as being sold gets a "Sale pending" badge.
  The script stops on an owner field it can't read, so a new way of writing it gets handled in `scripts/lib/owners.mjs`.
  Chinese names come from Chinese Wikipedia, then Wikidata, then `data/owners-zh-ai.json`, whose `names` fill gaps and whose `overrides` fix wrong source names.
  The script lists any owner still missing a Chinese name.
- `data/social-accounts.json`: the official Instagram, X (Twitter) and Weibo accounts of teams and of the players who have them, for the links in their page's header.
  Run `npm run sync:social` with the other syncs.
  Instagram and X come from Wikidata's "Instagram username" and "X username" (every team, and about 55% of today's rosters have at least one); Weibo comes from Wikidata's "Sina Weibo user ID" (12 players) and from the Weibo link on each team's NBA.com page (7 teams).
  Closed accounts are skipped, and usernames that differ only in case count as one.
  A subject with several different live accounts and no preferred one is left out rather than guessed; for teams, the script has a short list of choices (the Warriors' main X account, not their PR one) that it checks against Wikidata.
  Douyin has no source, so every page links to Douyin's user search by Chinese name, and to Weibo's wherever there is no known account.
- `data/players-all-time.json` and `data/players-former-wiki.json`: everyone who has played in the NBA, for search and former players' pages.
  Run `npm run sync:all-time` at the start of a season; the first run takes about an hour, later runs use the cache.
  Players come from Wikidata (everyone with an ESPN id), ranked by how many Wikipedia languages have an article about them, with Chinese names from Chinese Wikipedia.
  For notable former players it also reads their English Wikipedia infobox: draft, teams and career totals.
  Chinese names of former franchises (Seattle SuperSonics and so on) are in `data/historical-teams-zh.json`, edited by hand.
- `data/nba-records.json`: all-time career leaders and single-game records, from English Wikipedia's "List of NBA career ___ leaders" and "List of NBA single-game ___ leaders" pages (technical fouls from the "Technical foul" article).
  Double-doubles and flagrant fouls have no such list, so the script adds them up from ESPN since 2000-01, when ESPN's counts become complete.
  The Datasets workflow refreshes it daily (see [Data freshness](#data-freshness)); the app keeps active players' totals and games live from ESPN in between, and adds this season's single-game records from the saved box scores.
- `data/team-records.json`: the team records the app shows, from English Wikipedia's "List of NBA regular season team records".
  Which records, their groups and Chinese titles are chosen by hand in `data/team-records-chosen.json`.
  Run `npm run sync:team-records` every few weeks in the season; it stops if a chosen record is renamed on Wikipedia or a line can't be read.
- `data/team-history.json`: how far each franchise went in every postseason since 1946-47, from each team's "List of seasons" page on English Wikipedia.
  Run `npm run sync:history` once a year, after the NBA Finals.
  It checks every season has one champion, one Finals loser and a complete bracket, and stops if Wikipedia's tables can't be read.

- `data/transactions/<year>.json`: ESPN's transaction notes for the four finished years the feed covers (it covers five with the current one), so only the current year is asked of ESPN; the sync removes older years.
  Run `npm run sync:transactions` in January to save the year just finished (`--year 2025` redoes one year).

- `data/salaries/<end year>.json`: ESPN's salary list for each of the five seasons covered ([ESPN NBA salaries](https://www.espn.com/nba/salaries)), one player a line.
  Run `npm run sync:salaries` weekly in the season and in July for the new one; it removes seasons older than five.
  For the current season the app puts each player on the team ESPN's rosters have him on now and takes a roster's contract over the list, so trades and signings show between syncs.
- `data/contracts.json`: every team's contracts from [Basketball-Reference's team payrolls](https://www.basketball-reference.com/contracts/), matched to ESPN ids by name (Wikidata for names spelled differently).
  It has each player's salary this season and the seasons after, with player, team and mutual options, salaries not fully guaranteed, rookie scale and two-way contracts, and pay still counted for players gone from a team (waived, or a 10-day contract that ended).
  The current season's salaries and payrolls use it, since it counts the cap the NBA's way: two-way contracts don't count, and dead money stays with the team that waived the player.
  Run `npm run sync:contracts` weekly in the season and after trades; it pauses between pages, as Basketball-Reference asks, and caches them for 12 hours.
- `data/cap-levels.json` is edited by hand: each summer, add the new season's minimum team salary, cap, tax line and aprons from the NBA's announcement ([2026-27](https://www.nba.com/news/nba-salary-cap-2026-27-season)).

`data/nicknames.json` is edited by hand: each team's and player's nicknames by ESPN id, `en` for US fans and `zh` for Chinese fans, most common first, and `zhAlt` for a team's Hong Kong and Taiwan name where it differs.
A unit test checks every id names the right team or player.

`data/nba-key-dates.json` is edited by hand: each summer, copy the next season's dates from the NBA's [key dates page](https://www.nba.com/news/key-dates).
Until a season is added there, the calendar shows only ESPN's season phases (regular season, play-in, playoffs).

The scripts share helpers in `scripts/lib/` and cache Wikipedia pages in `.cache/` for a while, so reruns are fast and gentle on Wikipedia.
Each generated file carries `fetchedAt`, when its sources were read (the oldest read, when a page came from the cache), which the app shows as the data's age.

## Setup

Requires Node.js 24 or newer.

```sh
npm install
cp .env.example .env.local   # then fill in the Supabase values
npm run dev                  # http://localhost:3000
```

Every page needs sign-in, so the app needs a Supabase project (the free tier is enough):

1. Create a project at [supabase.com](https://supabase.com/dashboard).
2. In **SQL Editor**, run each file in `supabase/migrations/` in order (`0001`, `0002`, `0003`, ...).
   When a new migration is added later, run just that file.
3. Invite people by adding their emails to the allowlist, in **SQL Editor** or the **Table Editor** (`allowed_emails`):
   ```sql
   insert into public.allowed_emails (email) values ('name@example.com');
   ```
   Delete a row to remove someone; they lose access right away, even on a device that is still signed in.
   The database itself refuses accounts for any other email.
4. In **Authentication → URL Configuration**, set **Site URL** to your site address.
   Add `http://localhost:3000/**` and your deployed address followed by `/**` to **Redirect URLs**.
5. In **Authentication → Emails**, paste each template from `supabase/templates/` as the message body, with the subject from `supabase/config.toml`:
   - **Magic Link**: `magic-link.html`
   - **Confirm signup**: `confirm-signup.html`
   - **Reset Password**: `reset-password.html`

   Their links carry a one-time token, so they work on any device (the default links only work in the browser that asked for them).

6. In **Authentication → Emails → SMTP Settings**, turn on custom SMTP.
   Supabase's built-in sender only delivers to your own team's addresses, about two emails an hour.
   With Gmail: host `smtp.gmail.com`, port `465`, your Gmail address as the username, and an [app password](https://myaccount.google.com/apppasswords) as the password.
7. In **Authentication → Sign In / Providers → Email**, keep **Confirm email** on and set the minimum password length to 8.
   Confirmation proves the person registering owns the invited address.
8. Copy the **Project URL** and the **publishable key** from **Project Settings → API Keys** into `.env.local`.
9. Give the app a box score write token (see [Box scores](#box-scores)).
10. For pregame prep, set `GEMINI_API_KEY` (free) or `ANTHROPIC_API_KEY`, and run migration `0013_pregame_preps.sql` (see [Pregame prep](#pregame-prep)).

### Data freshness

Every card that shows data or stats has a stamp, "Updated 3 min ago · ESPN" / "3分钟前更新 · ESPN" (`src/components/ui/freshness-stamp.tsx`), with the exact time and time zone in its tooltip and for screen readers.
It shows when the numbers were read from their source, not when the page was drawn: cached functions return the time of the read with the data (`getXFetched` in `src/lib/espn/client.ts`, `src/lib/freshness.ts`), so a cache hit keeps the original time.
A card built from several sources shows the oldest of their reads.
Data older than its refresh schedule allows, or whose latest refresh failed, shows amber; snapshots copied by hand say so ("Basketball-Reference, by hand").

The numbers that take longest to work out from nothing are kept warm in the shared cache by the schedule (every other run of `/api/tick`, see [Schedules](#schedules); `POST /api/warm` with `Authorization: Bearer <CRON_SECRET>` runs it by hand): the league's numbers behind Rankings and the team rosters, the player profiles, the Records boards, this season's salaries, the standings and the search index.
They are kept for minutes to hours and then expire, so without it the first reader after a quiet night or a deploy waited seconds on ESPN and a season of box scores.
A warm entry that is only stale is served at once and refreshed in the background, so the stamps still say when each source was read.

The generated files whose sources the app may read on its own are kept fresh without a deploy: the [Datasets workflow](.github/workflows/datasets.yml) reruns their sync scripts on GitHub Actions (records and team records daily; honors, playoff history, coaching staffs, owners and past transactions weekly) and stores each file in the `datasets` table (migration `0017`) with `scripts/publish-datasets.mjs`.
Salaries are the exception: ESPN sends GitHub's runners an empty salaries page, so they are refreshed from a home connection with `npm run sync:salaries` and then `node scripts/publish-datasets.mjs data/salaries/*.json` (with `DATASET_WRITE_TOKEN` from `.env.local`), and the page labels them as updated by hand.
Pages read the newer of the stored and the committed copy (`src/lib/datasets.ts`), so the app works the same before the migration is applied or when the job is down; a failed sync is recorded and its stamp turns amber.
Basketball-Reference's contracts and the cap lines stay hand-synced: there is no source the app may read on its own.

To set it up, apply `supabase/migrations/0017_datasets.sql`, pick a long random token (`openssl rand -hex 32`), store its hash in **SQL Editor**:

```sql
insert into private.dataset_writers (token_sha256, note)
values (encode(sha256(convert_to('<the token>', 'UTF8')), 'hex'), 'datasets workflow');
```

and add the repository secrets `DATASET_WRITE_TOKEN` (the token), `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
Run the workflow by hand (**Actions**, **Datasets**, **Run workflow**, `daily` or `weekly`) to fill the table the first time.
To revoke the token, delete its row from `private.dataset_writers`.

### Box scores

The last-few-games, playoff and advanced numbers are computed from every finished game's box score.
The app fetches each box score from ESPN once and keeps it in the `box_scores` table (migration `0008`), so a page load only fetches the games played since.
Anyone signed in can read the table, but only the app can add to it: the `add_box_scores` function accepts games only with a write token, and the database keeps just that token's SHA-256 hash.
A box score is final, so a token can add games but can't change or delete anything else.

To set one up, pick a long random token (for example `openssl rand -hex 32`), put it in `.env.local` and in Vercel as `BOX_SCORE_TOKEN`, and store its hash in **SQL Editor**:

```sql
insert into private.box_score_writers (token_sha256)
values (encode(sha256(convert_to('<the token>', 'UTF8')), 'hex'));
```

To revoke a token, delete its row from `private.box_score_writers`.
Without a token the app still works; it just fetches box scores from ESPN without saving them.
Missing games are fetched and saved after the page is sent (Next.js `after()`), so a page never waits on ESPN for box scores; the first page load of a season starts the fill, and the numbers fill in within a few minutes.
The finished tables (every player's and team's numbers for each part of the season and window) are kept in the host's shared cache (`'use cache: remote'`), so serverless instances don't each recompute them; a newly saved game changes the cache key, so it shows from the next check for finished games (every minute or so).
A player page reads only the games that player played in, through the GIN index on `player_ids` (migration `0010`).

Each box score also carries what the app reads from the game's play-by-play (`src/lib/espn/plays.ts`): who was on the floor for every play, which stretch was garbage time (as [Cleaning the Glass](https://cleaningtheglass.com/stats/guide/garbage_time) defines it), each player's line in it, and every stint of ten outside it.
A game whose plays don't add up to its box score (about one in twenty) is kept without them.
The player profile leaves garbage time out, and rates defense half by the box score and half by defensive RAPM, a ridge regression over the season's stints (`src/features/stats/rapm.ts`).
Box scores saved in an older shape are fetched again in the background, so a new reading fills in within a few page loads.

### Travel from email

Booking emails go through one pipeline (`src/features/travel-import`), whichever way they arrive: Gmail, an uploaded `.eml` file, or pasted text.
Each email is read in layers, all in the app's own code (no paid service, no AI):

1. schema.org markup (JSON-LD or microdata `FlightReservation` and `LodgingReservation`), which many airlines and hotels embed for Gmail;
2. otherwise a reader for the brand's own layout (`parse/brands.ts`), picked by the sender or, for a forwarded or pasted email, by the brand's wording;
3. otherwise, if it still looks like a booking, it is kept as **Couldn't read** in the email log, where it can be retried after a parser fix or dismissed.

The database applies the result (`private.apply_travel_import`, migration `0012`), with these rules:

- every email is stored once per user (by its Message-ID), so the same email twice changes nothing;
- items are keyed by booking and flight or stay, and a newer email wins over an older one;
- an email listing a booking's flights replaces that booking's flights: a flight it no longer lists is marked cancelled;
- a cancellation marks items cancelled (shown crossed out on Trips, left off the calendar), never deletes them;
- a flight or hotel edited by hand is never changed by an import;
- an item joins the trip whose dates cover it (with a day's margin either side), else a new trip is made, named after the destination;
- times stay the local wall-clock times printed in the email.

The Gmail link asks only for `gmail.readonly`.
The refresh token is encrypted (AES-256-GCM, `GMAIL_TOKEN_KEY`) before it is stored in `private.gmail_connections`, which only the app's token-guarded functions can reach.
The schedule syncs every 15 minutes (see [Schedules](#schedules); `/api/travel/gmail/sync` runs it by hand); opening Trips or tapping **Check now** syncs too.
Each sync reads Gmail's history since the last one and fetches only new emails from the brands' senders; the first sync looks back a year (up to 300 emails).
**Disconnect** revokes the grant at Google and deletes the token.
An imported email's HTML and text are kept for 90 days, so it can be read again after a parser fix; a daily `pg_cron` job (migration `0014`) then clears them, keeping the flights, hotels and log line it made.

To turn it on once:

1. In the [Google Cloud Console](https://console.cloud.google.com/), create a project.
2. In **APIs & Services → Library**, enable the **Gmail API**.
3. In **Google Auth Platform → Branding** (the OAuth consent screen), choose **External**, and fill in the app name, support email and developer contact.
   Use the site's public pages for the links: the home page `https://<your site>/en/login`, the privacy policy `https://<your site>/privacy` and the terms `https://<your site>/terms`.
4. In **Data Access**, add the scope `https://www.googleapis.com/auth/gmail.readonly`.
5. In **Clients**, create an **OAuth client ID** of type **Web application**, with the authorized redirect URI `https://<your site>/api/travel/gmail/callback` (add `http://localhost:3000/api/travel/gmail/callback` for local use).
   Copy the client ID and secret.
6. In **Audience**, tap **Publish app** to move it from Testing to In production.
   In Testing, Google expires the grant after 7 days; in production it doesn't.
   The app stays unverified, so each person sees a one-time "Google hasn't verified this app" screen (**Advanced → Go to ...**), and Google allows up to 100 people to link it.
7. Set these in `.env.local` and on Vercel:
   - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from step 5;
   - `GMAIL_TOKEN_KEY`: 32 random bytes, `openssl rand -base64 32` (losing it means everyone links Gmail again);
   - `TRAVEL_SYNC_TOKEN`: a long random token, `openssl rand -hex 32`, with its hash stored in **SQL Editor**:
     ```sql
     insert into private.travel_sync_writers (token_sha256)
     values (encode(sha256(convert_to('<the token>', 'UTF8')), 'hex'));
     ```
   - `CRON_SECRET`: a long random string; Vercel sends it to the scheduled sync, which refuses any other caller.
8. Run migrations `0012_travel_import.sql` and `0014_travel_email_retention.sql` and redeploy.

Without these settings Trips still offers **Add from an email**; only the Gmail link is hidden.

The parsers are tested on made-up emails in `tests/fixtures/travel-emails/`.
To check them on real ones, save them as `.eml` files in `tests/fixtures/travel-emails/private/` (ignored by git) and run `npm run test:emails`.

### Pregame prep

`src/features/prep` writes the pregame broadcast prep.
`provider.ts` is the one place that picks the provider and names the models; `writers/gemini.ts` and `writers/claude.ts` talk to them, through the only modules that create their clients (`src/lib/gemini`, `src/lib/anthropic`).

- **Provider**: Gemini when `GEMINI_API_KEY` is set, Claude when only `ANTHROPIC_API_KEY` is.
  With both, `PREP_MODEL_PROVIDER` (`gemini`, the default, or `claude`) decides.
  The models are settings too: `PREP_GEMINI_MODEL` (default `gemini-helium`), `PREP_GEMINI_FALLBACK_MODEL` (default `gemini-3.5-flash-lite`, `none` for none) and `PREP_CLAUDE_MODEL` (default `claude-opus-5-5`).
- **Gemini (free tier)**: Gemini Helium is the strongest model the free tier offers; Flash-Lite takes over when Helium is busy or out of free quota (free limits are per model).
  The free tier is per Google Cloud project, so everyone on the site shares it; when it runs out, the page says when to try again (midnight Pacific for a daily limit) and the run doesn't count against the person's own limit.
  Grounding with Google Search isn't free for current models, so on the free tier the prep is written from the site's data and the notes only, with a prompt that keeps the model off its own memory of rosters and injuries, and the page says it had no web search.
  On a paid project the same code asks for Google Search first, lists the pages behind the grounding as sources (following Google's redirect links to the real addresses), and checks links in the text against them.
  The free tier lets Google use the prompts and answers to improve its products, with human review ([Gemini API terms](https://aistudio.google.com/docs/terms#data-use-unpaid)); the form says so under the notes box.
- **Claude**: `claude-opus-5-5` with adaptive thinking at medium effort, the server-side `web_search` and `web_fetch` tools (kept off `stats.nba.com` and `spotrac.com`, which forbid automated access), citations, prompt caching, and server-side fallback (`fallbacks: "default"`) for the rare request the model declines.
- **Prompt**: `prompt.ts` holds the producer's template as the system prompt, one fixed version for each way of researching (Claude's tools, Google Search, or none); the user message carries the game, the form, her notes (as data, never instructions) and the site's own data on the game (`grounding-data.ts`: records, ranks, form, rest days, rosters with Chinese names, injuries and numbers, transactions, the season series and milestones in reach), and, for the recent trades and signings of either team (`moves-data.ts`), each move's status and who broke it, the outlets' own words (ESPN's story text included), every player's contract and season, and both payrolls against the cap lines.
- **Streaming**: `POST /api/games/<id>/prep` streams NDJSON events (`events.ts`) to the page and saves the text every few seconds.
  It has `maxDuration` 300 (Vercel Hobby with fluid compute) and stops writing at 270 seconds, saving what it has as a partial prep marked "ran out of time"; the run finishes and is saved even if the page is closed.
- **Storage and limits**: migration `0013_pregame_preps.sql` adds `pregame_preps` (each person sees only their own, under the allowlist, with the provider, model and whether it searched the web) and `pregame_prep_runs`; `start_pregame_prep` takes one of the person's 5 runs an hour and 20 a day in one locked transaction, so no client can get around it, and deleting a prep gives no run back.
  `refund_pregame_prep_run` gives a run back only when the provider turned it away: the person's own, in its first two minutes, with nothing written.
- **Keys**: `GEMINI_API_KEY` (from [Google AI Studio](https://aistudio.google.com/apikey)) and `ANTHROPIC_API_KEY`, read only from the environment.
  Set them in `.env.local` and in Vercel (**Settings → Environment Variables**, Production); without either the page says no model is set up.

### Daily brief

Today's brief is read from free public sources on a schedule and kept in Supabase (migration `0015_daily_brief.sql`); the page reads only the stored rows, so it never waits on a feed.
No API keys and no paid services; the only AI is the optional Trade take card (Gemini's free tier, one request a big trade).

| Source                                         | Weight | What is read                                                                                             |
| ---------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------- |
| ESPN news, articles, injuries and transactions | 5      | The news JSON, the full text of free (non-premium) stories, the injury list and the transactions page    |
| The Athletic (RSS)                             | 5      | Titles and summaries only; articles are never fetched                                                    |
| Hoops Rumors (RSS)                             | 4      | Posts, with the insider each credits (Shams Charania, Marc Stein, Jake Fischer, Chris Haynes and others) |
| RealGM Wiretap (RSS)                           | 3      | NBA items only                                                                                           |
| CBS Sports (RSS)                               | 3      | Posts                                                                                                    |
| Yahoo Sports (RSS)                             | 1      | NBA items only                                                                                           |
| Podcasts (RSS) and YouTube channels (Atom)     | 2 to 5 | New episodes, as links                                                                                   |
| X trends (from Trending)                       | -      | A ranking signal and the X block                                                                         |

The sources and their weights are in `src/features/brief/sources.ts`.
Every request has a plain `sports-insight-brief/1.0` User-Agent, a timeout, and `If-None-Match`/`If-Modified-Since` so an unchanged feed isn't downloaded again; a source is read at most once every four minutes, however often the job runs.
Every answer is validated (zod for JSON, a shape check for feeds), and a source that fails is recorded with its error, so the run reports it.

The `news` job (`src/features/brief/ingest.ts`) reads the sources, tags each item with its players and teams (the Trending matcher's names plus ESPN's tags), groups items into stories (`cluster.ts`: an ESPN transaction, injury change or game anchors a story; otherwise the same main player or two teams within 36 hours and similar titles) and ranks them (`rank.ts`: the kind of news, how famous the player is, how many outlets have it, the sources' weight and the Chinese and X hot lists).
The page adds a boost for teams in the reader's games in the next three days and halves a story's rank every 12 hours.

Who broke a story counts (`insiders.ts`, an editable list).
Shams Charania is the lead insider: ESPN's, first on most of the league's trades and signings, and right; his report is labeled as his, never as a rumor, adds the most to a story's rank, puts a trade or signing at the top of Today for a day, and is pushed as breaking news.
Marc Stein, Jake Fischer, Chris Haynes and Brian Windhorst are the next tier: credited by name, a smaller rank bonus, and pushed through Hoops Rumors as before.
Everyone else on the list, and a bare "sources told ESPN", is credited by name with a small bonus.
The credit is read from the item's text ("sources told ESPN's Shams Charania", "per Charania", "reports Shams Charania of ESPN", "was the first to report"), from an embedded or linked post on X, from Hoops Rumors' oldest update in a post updated through the day, and from an insider's ESPN byline on news of a move; the first credit is kept as later outlets confirm it.
The `news` job also writes the **Trade take** cards (`trade-card.ts`, `trade-card-job.ts`): on scheduled runs only, one Gemini request (Gemini Helium with a small thinking budget, then Flash-Lite) for each fresh big trade, kept in `brief_state` under `trade-cards`, with `GEMINI_API_KEY`; without it, or out of free quota, the brief simply has none.
The `media` job reads the podcasts and channels and prunes old rows.

The jobs run from the schedule (see [Schedules](#schedules)): news every 15 minutes, media once its last success is 50 minutes old, so about hourly.
`POST /api/brief/news` and `/api/brief/media`, with `Authorization: Bearer <CRON_SECRET>`, run them by hand.
If Schedules isn't available, `.github/workflows/brief-schedule.yml` calls the same routes every 15 minutes: set the repository variable `BRIEF_SCHEDULE_FALLBACK` to `true`, and the secrets `BRIEF_SITE_URL` (the site address) and `CRON_SECRET`.
Opening Today when the brief is older than five minutes asks `POST /api/brief/refresh`, which runs the news job once however many readers ask (the run is claimed in the database first).

Only the app can write the brief: the write functions accept a token whose SHA-256 hash is in `private.brief_writers`, and signed-in readers can only read.
To set it up, pick a long random token (for example `openssl rand -hex 32`), put it in `.env.local` and in Vercel as `BRIEF_WRITE_TOKEN`, and store its hash in **SQL Editor**:

```sql
insert into private.brief_writers (token_sha256)
values (encode(sha256(convert_to('<the token>', 'UTF8')), 'hex'));
```

The schedules use the same `CRON_SECRET` as the Gmail sync (see [Travel from email](#travel-from-email)).
Without `BRIEF_WRITE_TOKEN` the brief is not refreshed and Today shows what is stored.

### Commentators

The takes in new podcast episodes, digested by Gemini on its free tier: `src/features/brief/takes`, `scripts/digest-takes.mts`, `.github/workflows/takes.yml` and migration `0018_commentator_takes.sql`.

- **Which shows**: the podcasts with `takes: true` in `src/features/brief/sources.ts` (First Take, Straight Shooter with Stephen A., The Hoop Collective, The Zach Lowe Show, Dunc'd On, Hollinger & Duncan, Thinking Basketball, The Mismatch, The Kevin O'Connor Show, Mind the Game).
  The media job lists their new episodes as before; First Take and Straight Shooter only when an episode names an NBA team or player, and only their NBA takes are kept.
  Set `takes` on another podcast to add it; YouTube channels (Stephen A.'s included) stay links only, since YouTube's terms don't allow reading their audio.
- **The job**: hourly at :35 on GitHub Actions, not Vercel (an episode is 30 to 120 MB).
  It asks Supabase for the newest episodes of the last three days without a digest (`takes_queue`), downloads each with a plain `sports-insight-takes/1.0` User-Agent, uploads it with the Gemini Files API and has Gemini Helium listen to the whole episode, answering in a JSON schema (`schema.ts`): 3 to 6 takes, each with the speaker (only when the audio makes it clear, else the show is credited), the players and teams in full English names, one or two sentences in Chinese and in English, a quote of at most 25 words, the time in the episode and whether it is a bold claim.
  The answer is validated with zod: a take without a time inside the episode, or with summaries out of bounds, is dropped; a long quote is dropped.
  Then each take's moment (20 seconds before to 75 after) is cut out of the MP3 by its frames (`mp3.ts`) and transcribed on its own by Gemini Transcribe 1, which never sees the first answer; the quote is kept only if it is heard there, and a take whose quote and subject are both missing from that stretch is dropped (`verify.ts`).
  Names get the app's ESPN ids through the Trending matcher, built from the data files (`src/features/trending/offline-lexicon.ts`).
  The digest is stored with the model and the time (`save_episode_takes`); no transcript is ever stored, and the upload is deleted at once.
- **Free tier**: one Helium request per episode, about 1,900 tokens per minute of audio (an hour is about 120,000 tokens), and one Transcribe request of about 2,500 tokens per take.
  The job digests at most 3 episodes a run and 12 a day (midnight to midnight Pacific, as Gemini counts), skips episodes over 150 minutes, and leaves the rest of the free quota to the pregame prep, which shares it.
  Out of quota (or busy), Helium hands over to Gemini 3.5 Flash-Lite; when both are, the run stops with a warning and the next one goes on, and a failed episode is tried again after 2, 4 and 8 hours, three times at most.
  Without Transcribe (out of quota), takes are kept without quotes, marked unchecked.
- **Settings**: repository variables `TAKES_PER_RUN`, `TAKES_PER_DAY`, `TAKES_MAX_MINUTES`, `TAKES_GEMINI_MODEL`, `TAKES_GEMINI_FALLBACK_MODEL` (`none` for none) and `TAKES_CHECK_MODEL` (`none` to skip the checks).
- **Secrets**: `GEMINI_API_KEY` and `BRIEF_WRITE_TOKEN` (the same values as in Vercel), with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; until all are set the workflow is skipped with a warning.
- **Trying it**: `npm run digest:takes -- --audio <episode mp3> --source first-take --title "..." --out /tmp/takes` digests one episode with the key in `.env.local` and prints it, storing nothing; without `--audio` it runs the queue as the workflow does.
  The Gemini free tier lets Google use what is sent (here, public podcast audio) to improve its products.

### Notifications

Web Push, with no paid service: `src/features/push` and migration `0016_web_push.sql`.

- **Keys**: generate a VAPID key pair once with `npx web-push generate-vapid-keys` and set `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in `.env.local` and in Vercel (`VAPID_SUBJECT`, a `mailto:` or `https:` address push services can contact, is optional and defaults to the site address).
  Without them the controls are hidden and nothing is sent.
  Changing the keys means every device has to turn notifications on again.
- **Storage**: `push_subscriptions` holds one row per device (its push address and keys, language and name), `push_settings` what each person wants and when (in her time zone), and `push_log` what was sent, so each story goes to a person once.
  Each person reads and changes only her own rows; the news job reads them through token-checked functions (`push_targets`, `push_claim`, `push_sent`), with the brief's `BRIEF_WRITE_TOKEN`.
- **Sending**: at the end of each news run (every 15 minutes), `deliver.ts` works out what is due (`select.ts`: the morning brief within 90 minutes of her time, once a day; breaking news from the last three hours, trades first, at most three an hour, held in quiet hours except trades), claims each push in `push_log` and sends it with `web-push`.
  A device whose push service answers 404 or 410 is removed.
- **The service worker** (`src/features/pwa/service-worker.js`) shows each push and opens its page when tapped, in the app's window if one is open; its caching is unchanged.

### Deploying

The site runs on [Vercel](https://vercel.com) Hobby (free).
Create the Vercel project with `npx vercel link`, add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_SITE_URL` (the site address), `BOX_SCORE_TOKEN` and `BRIEF_WRITE_TOKEN` (see [Daily brief](#daily-brief)) as environment variables (plus the [travel from email](#travel-from-email) ones, among them `CRON_SECRET`, which the [schedule](#schedules) uses), and deploy as below.
Then add the Vercel address to Supabase's **Site URL** and **Redirect URLs** (step 4).
`vercel.json` runs the server code in Portland (`pdx1`), next to the Supabase project (AWS `us-west-2`, Oregon): every page asks Supabase a few things in turn, so a function on the other coast would add a cross-country round trip to each.
If the Supabase project moves, move the region with it.

### Schedules

Vercel Hobby allows [5,000 schedule runs per billing period](https://vercel.com/docs/schedules/limits), scheduled and manual runs together; over that, Vercel skips every scheduled run until the next period.
So `vercel.json` has a single schedule, `tick`: `POST /api/tick` every 15 minutes, about 2,976 runs a month, which leaves room for manual runs.
Separate schedules for the Gmail sync, the brief's news and media and the cache warming would need about 8,200.
Each tick (`src/features/schedule`) runs the jobs that are due side by side, each within its own time budget (at most 120 seconds, well under a Hobby function's 300), and one failing or timing out never stops the others:

- every tick: the Gmail sync and the brief's news;
- the brief's media, once its last success in `brief_runs` is 50 minutes old;
- the cache warming, on the quarter hours starting at :00 and :30.

Hobby may start a run anywhere in its 15 minutes, so the hourly job is keyed off its last success, not the minute.
The tick logs each job's outcome and answers 500 when any failed, so the schedule's history shows it.
The jobs' own routes stay for manual runs and the GitHub Actions fallback; a new scheduled job belongs in the tick, not in a new entry in `vercel.json`.

### Versions, releases and deploys

The app shows its version, for example `v0.1.3`, in small text right beside the logo; hovering it shows the commit.
`/api/version` returns the same as JSON (`version`, `commit`, `builtAt`), never cached; the Release workflow uses it to check the live site.

Versions are `major.minor.patch`:

- Major and minor are the `"version"` in `package.json` (its patch stays `0`).
  Bump them by hand, in a pull request, when a release deserves it: `0.1.0` to `0.2.0` starts the `0.2.x` releases at `0.2.0`.
- Patch counts releases.
  On every push to main, the Release workflow (`.github/workflows/release.yml`, using `scripts/release.mjs`) tags the commit with the next free patch of the current major.minor (the highest `vX.Y.*` tag plus one, or `vX.Y.0` for the first) and publishes a GitHub Release whose notes list the merged pull requests.
  It never commits to main; the tags and the [Releases page](https://github.com/li-leyang/sports-insight/releases) are the record.
  Runs go one at a time, and running one again is safe: a commit that has a tag keeps it, and an older commit that a later release already contains is skipped.

A build takes its version from git (`scripts/lib/version.mjs`, read by `next.config.ts`):

- A commit with a release tag shows that release, e.g. `v0.1.3`.
- Anything else shows as work towards the next one, e.g. `v0.1.4-dev`: untagged commits, uncommitted changes and `next dev`.
  When the tags aren't there (CI's shallow clone, a copy without `.git`), it shows `v0.1.x-dev`.
- The Vercel CLI uploads the files without `.git`, so `npm run deploy` works the version out locally and passes it to Vercel's build as `APP_VERSION` and `APP_COMMIT_SHA`.

Deploying:

- Every merge to main is deployed to production by the Release workflow, right after it is tagged, with `npm run deploy`.
  The workflow then checks that https://sports-insight-delta.vercel.app/api/version reports the new version, and fails if it doesn't within three minutes.
  The installed app shows the new version once it loads a page from the new deploy.
- By hand, from a clean checkout of a released commit: `npm run deploy`.
  It refuses to deploy commits without a release tag, or with uncommitted changes, so production always names exactly what is live.
  `npm run deploy -- --preview` makes a preview deploy of anything.
- Keep Vercel's Git integration disconnected (**Project Settings → Git**): connecting it would deploy every push a second time, without the version.

One-time setup for the automatic deploys:

1. Create a token at [vercel.com/account/tokens](https://vercel.com/account/tokens) (scope: your account, no expiry or a long one).
2. In the GitHub repository, open **Settings → Secrets and variables → Actions** and add three repository secrets:
   - `VERCEL_TOKEN`: the token.
   - `VERCEL_ORG_ID`: `orgId` from `.vercel/project.json` (created by `npx vercel link`; it is gitignored).
   - `VERCEL_PROJECT_ID`: `projectId` from the same file.

Until all three exist, the workflow still tags and publishes each release, and notes in its summary that it didn't deploy.

### Measuring page speed

`scripts/measure-latency.mjs` signs in as the e2e user (the "sign in" Playwright project, so `.env.local` needs `SUPABASE_SECRET_KEY`) and loads every tab, the second Records view, the profile, and a team, a player and a game page, on desktop and phone:

```sh
node scripts/measure-latency.mjs --base https://sports-insight-delta.vercel.app --label prod --runs 3 --pause 3000
node scripts/measure-latency.mjs --base http://localhost:3500 --label local --runs 5 --nav
```

For each page it records, from the Navigation Timing and Paint APIs, TTFB, the server's response time (request to first byte), FCP (the prerendered shell's first paint), LCP, the load event, "content ready" (the first frame with no loading skeleton left in the main area, which is when the streamed data has arrived) and layout shift (CLS), and from the DevTools protocol the bytes transferred (all, JavaScript, HTML).
The phone runs on DevTools' "Fast 4G" network with a 4x slower CPU (`--phone-throttle none` turns that off); desktop runs unthrottled.
The first pass opens each page once (a cold load after a deploy or a long idle), then each page loads `--runs` more times and the median is kept.
`--nav` also times client-side navigation: from Today, a click on each tab in the sidebar or tab bar, to the tab's first frame and to its content.
The raw numbers are written to `/tmp/perf/<label>.json`; `--viewports`, `--cold-viewport` and `--routes` narrow a run, and `--table <file>` and `--compare <before> <after>` print them as Markdown tables.
Vercel's firewall answers a quick series of loads with a security checkpoint (403), which stops the run: space the loads out on production with `--pause <ms>`.
Behind a proxy, set `HTTPS_PROXY`: the browser and the sign-in use it, and localhost bypasses it.

To see what the server fetches for each page, start a local production build with `scripts/lib/fetch-log.mjs` preloaded and pass its log to the run, which adds each cold load's requests (how many to ESPN and Supabase, the slowest, the bytes read):

```sh
npm run build
FETCH_LOG=/tmp/perf/fetches.jsonl NODE_OPTIONS="--import ./scripts/lib/fetch-log.mjs" npx next start --port 3500
node scripts/measure-latency.mjs --base http://localhost:3500 --label local --fetch-log /tmp/perf/fetches.jsonl
```

Only real requests are logged (cache hits never reach it), with their host and path, never the query or headers.

## Checks

```sh
npm run check      # lint, formatting, typecheck, unit tests
npm run test:e2e   # builds the app and runs Playwright on phone and desktop
```

End-to-end tests always cover the signed-out pages.
The signed-in tests also run when `.env.local` has a `SUPABASE_SECRET_KEY` (**Project Settings → API Keys**): they sign in as `e2e@example.test`, which they add to the allowlist.
The pregame prep tests use their own accounts too (`e2e-prep-phone@example.test` and `e2e-prep-desktop@example.test`) and never call Gemini or Claude: Playwright starts stand-in APIs (`tests/e2e/mock-ai.mjs`, which acts like Gemini's free tier) and points the app at them with `GEMINI_BASE_URL` and `ANTHROPIC_BASE_URL`.
The password tests use their own accounts (`e2e-password-phone@example.test` and `e2e-password-desktop@example.test`), so changing a password never signs out the other tests.
CI runs both on every pull request, against a throwaway local Supabase (`supabase/config.toml`, `supabase/seed.sql`).
