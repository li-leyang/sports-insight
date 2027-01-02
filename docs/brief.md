# Today's brief, commentator takes and notifications

## Brief

The brief is read from free public sources on a schedule and stored in Supabase (migration `0015_daily_brief.sql`).
The page reads only the stored rows, so it never waits on a feed.

| Source                                         | Weight | What is read                                                    |
| ---------------------------------------------- | ------ | --------------------------------------------------------------- |
| ESPN news, articles, injuries and transactions | 5      | News JSON, full text of free stories, injury list, transactions |
| The Athletic (RSS)                             | 5      | Titles and summaries only; articles are never fetched           |
| Hoops Rumors (RSS)                             | 4      | Posts, with the insider each credits                            |
| RealGM Wiretap (RSS)                           | 3      | NBA items only                                                  |
| CBS Sports (RSS)                               | 3      | Posts                                                           |
| Yahoo Sports (RSS)                             | 1      | NBA items only                                                  |
| Podcasts (RSS) and YouTube channels (Atom)     | 2 to 5 | New episodes, as links                                          |
| X trends (from Trending)                       | -      | A ranking signal and the X block                                |

- Sources and weights are in `src/features/brief/sources.ts`.
- Requests send a plain `sports-insight-brief/1.0` User-Agent, a timeout and conditional headers; a source is read at most once every four minutes.
- Answers are validated (zod for JSON, a shape check for feeds), and a failing source is recorded with its error.
- The `news` job (`ingest.ts`) tags items with players and teams, groups them into stories (`cluster.ts`) and ranks them (`rank.ts`: kind of news, player fame, outlet count, source weight, Chinese and X hot lists).
- A story ends 36 hours after its first item, so a long-running saga starts a new story instead of growing forever, and an injury report joins only a story mainly about its player.
- A trade or signing keeps its first report as the headline; any other story shows the heaviest outlet's item of its last 12 hours, so a recap replaces the preview and the latest injury news replaces the first.
- The page adds a boost for teams in the reader's games in the next three days and halves a story's rank every 12 hours.
- The `media` job reads podcasts and channels and prunes old rows.
- Both run from the schedule (`/api/tick`): news every tick, media once its last success is 50 minutes old, so about hourly; `POST /api/brief/news` and `/api/brief/media` run them by hand.
- Opening Today when the brief is over five minutes old calls `POST /api/brief/refresh`, which runs the news job once however many readers ask (claimed in the database first).
- Only the app can write: the write functions need `BRIEF_WRITE_TOKEN`, whose hash is in `private.brief_writers`; without it the brief isn't refreshed.

### Insiders

- Who broke a story is read by `insiders.ts`, an editable list, from the item's text, embedded or linked X posts, Hoops Rumors' oldest update and ESPN bylines; the first credit is kept.
- Shams Charania is the lead insider: his report is labeled as his, never a rumor, adds the most rank, pins a trade or signing to the top of Today for a day, and is pushed as breaking news.
- Marc Stein, Jake Fischer, Chris Haynes and Brian Windhorst are the next tier, credited by name with a smaller bonus and pushed through Hoops Rumors.
- Everyone else on the list, and a bare "sources told ESPN", is credited with a small bonus.

### Trade take

- On scheduled news runs, each fresh big trade (Shams's or ESPN's, about a star or in three outlets) gets one Gemini request (`trade-card.ts`, `trade-card-job.ts`), kept in `brief_state` under `trade-cards`.
- It needs `GEMINI_API_KEY`; without it, or out of free quota, the brief has none.
- During a [live window](#live-windows) the card waits, the trade marked neither done nor failed, and the first run after the window writes it (a trade stays fresh for a day).

### Chinese names in AI text

- Every Chinese text a model writes uses the site's Chinese names: the headlines, the digest, the trend summaries, the trade cards, the commentators' takes, the prep and the post-game intents and translations.
- Each request carries a glossary of the names in it (for the takes, every team and the players the episode's title names), and whatever the model still leaves in English is replaced after it answers (`src/i18n/zh-names.ts`, applied through `site-zh-names.ts`).
- The replacement covers players' and head coaches' full names, teams' full names and nicknames ("Knicks", "Sixers"), and the item's own players' surnames alone when no one else in it shares them; it never touches URLs, English quotes or lines without Chinese (a prep's English questions).
- It runs again when stored text is read, so what was stored before it shows the same names, without writing anything back.
- Commentators and reporters have no Chinese names on the site and stay in English.

### Chinese headlines

- On scheduled news runs, the headlines of the stories News and Today show get a Chinese title and a one- or two-sentence summary (`translate.ts`, `translate-job.ts`), stored with the item (`news_items.title_zh`, `summary_zh`, `zh_model`, migration `0022_news_translations.sql`), so each is translated once.
- Requests go to Gemini 3.5 Flash-Lite, falling back to 3.1 Flash-Lite, 20 items each, at most two a run and one every 30 minutes unless 20 are waiting: about 30 to 50 requests a day.
- Each request carries the site's Chinese names for the players and teams in its items (`src/i18n/names.ts`, `player-names.ts`); an answer that uses another name, has no Chinese or is too long is refused, and an item refused twice stays in English.
- A changed title or summary clears the translation, and the job translates it again.
- Injury and transaction items are skipped: the page already writes them in Chinese.
- During a [live window](#live-windows) it waits like the trade cards; the first run after the window catches up.
- In Chinese the page shows the translation, marked "AI 翻译", with the English a tap away; without one, or in English, the English headline.

### Digest

- On scheduled news runs, the top five stories (the page's order, without a reader's own boost) get a digest of 3 to 5 bullets at the top of 今日要点 on Today and News, one story a bullet, in Chinese and English from the same request (`digest.ts`, `digest-job.ts`).
- It is written again only when the top stories change: a new first story, two new stories or headlines, or any change once it is six hours old; at most once an hour, on the Chinese headlines' models, waiting out [live windows](#live-windows).
- It is stored in `brief_state` under `news-digest`, so a page view never asks the model.
- A bullet is dropped when it names a player or team other than the site does, has no Chinese, is too long, or has a number its story's headlines and deks don't; with fewer than two left, the old digest stays.
- The page marks it "AI 摘要" with its time, and each bullet links to its story below, or on News when Today doesn't list it.

### Injuries

- Every read of ESPN's injury list is compared with the last one and the changes are kept for 60 days (`injury_changes`, `injuries.ts`).
- Today's injury card shows who is listed for both teams of her covered games today and the next one (the Prep tab's `my_games`), then the league's changes of the last 48 hours, netted per player, so a status that went and came back, or a player listed and taken off again, is no change; her games' teams and stars first.
- When the change history is younger than 48 hours, the card says since when; the history starts with the first read of the list.
- The whole list is `/injuries`, by team, with a search by team or player in either language, a team filter and the changes; Today and News link there, and it is not in the menus.

### Folding Today's cards

- Every card on Today folds to its header and a line (a count or the first item) from the button in its header, 44 pixels to tap on phones (`src/components/ui/fold.tsx`).
- What she folded is kept in the `si-folded` cookie for a year, read on the server (`src/lib/folded.ts`), so a folded card comes in folded and its placeholder is as tall; nothing moves on load.

## Commentator takes

Gemini digests new episodes of the podcasts with `takes: true` in `src/features/brief/sources.ts` (code in `src/features/brief/takes`, `scripts/digest-takes.mts`, migration `0018_commentator_takes.sql`).

- It runs hourly at :35 on GitHub Actions ([takes.yml](../.github/workflows/takes.yml)), not on Vercel, since an episode is 30 to 120 MB.
  The schedule's tick starts it on its first tick at or after :35 ([Workflow dispatch](operations.md#workflow-dispatch)), with GitHub's own `schedule:` as a backup.
- The job takes the newest undigested episodes of the last three days (`takes_queue`), uploads each to the Gemini Files API and asks Gemini Helium for 3 to 6 takes in a JSON schema (`schema.ts`), validated with zod.
- Each take's moment is cut from the MP3 (`mp3.ts`) and transcribed separately by Gemini Transcribe 1; a quote is kept only if heard there, and a take whose quote and subject are both missing is dropped (`verify.ts`).
- Only the digest is stored, with the model and time; no transcript is kept, and the upload is deleted at once.
- YouTube channels stay links only, since YouTube's terms don't allow reading their audio.
- Defaults: 3 episodes a run, 12 a day (Pacific), at most 150 minutes each, leaving free quota to the pregame prep.
- Out of quota, Helium hands over to Gemini 3.5 Flash-Lite; a failed episode is retried after 2, 4 and 8 hours, three times at most.
- During a [live window](#live-windows) a run digests nothing: it checks before it starts and before each episode, and the episodes left wait, neither done nor failed, for the first run after the window.
- Repository variables: `TAKES_PER_RUN`, `TAKES_PER_DAY`, `TAKES_MAX_MINUTES`, `TAKES_GEMINI_MODEL` (default `gemini-helium`), `TAKES_GEMINI_FALLBACK_MODEL` (default `gemini-3.5-flash-lite`, `none` for none) and `TAKES_CHECK_MODEL` (default `gemini-transcribe-1`, `none` to skip the checks).
- Secrets: `GEMINI_API_KEY`, `BRIEF_WRITE_TOKEN`, `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; until all are set the workflow is skipped with a warning.
- Try one episode locally without storing anything: `npm run digest:takes -- --audio <episode mp3> --source first-take --title "..." --out /tmp/takes`.

## Live windows

While she covers a game, the trade cards, the Chinese headlines, the trend summaries ([data.md](data.md#trend-summaries)) and the commentator takes leave the shared Gemini free tier to the [post-game tool](postgame.md), since free quotas are per model and per project and both use the same models.

- A window runs from 30 minutes before tip-off until 2 hours after the final, for every game anyone on the allowlist covers (`my_games`, the games the Prep tab lists).
- Set `LIVE_WINDOW_BEFORE_MINUTES` and `LIVE_WINDOW_AFTER_MINUTES` on Vercel to change it.
- Every tick of the schedule (`src/features/schedule/live.ts`) reads the covered games from their team schedules, reads the ones near now fresh from ESPN's game summary, works out the windows of the next 36 hours (`live-window.ts`) and stores them (migration `0020_live_windows.sql`, `set_live_windows`); `POST /api/live-windows` does it by hand, and the Brief schedule fallback calls it too.
- A final game ends at its last play's time; one still on stays open until at least now, so overtime extends it; a postponed or canceled game has none; one ESPN never calls final is closed 6 hours after tip-off; windows that overlap are merged.
- The jobs ask `live_busy_until` with `BRIEF_WRITE_TOKEN`; it answers only when the current window ends (or null), never which game or when the next one is.
- Until the migration is applied, the tick's `live` job fails and both jobs go ahead as before; if the windows can't be read, they also go ahead.
- The windows are stored ahead of time, so a window starts on time even if the tick before it was late.

## Notifications

Web Push with no paid service (`src/features/push`, migration `0016_web_push.sql`).

- Generate VAPID keys once with `npx web-push generate-vapid-keys`; `VAPID_SUBJECT` (`mailto:` or `https:`) defaults to the site address.
- Without the keys, the controls are hidden and nothing is sent.
- `push_subscriptions` has one row per device, `push_settings` each person's choices, and `push_log` what was sent, so a story goes to a person once.
- At the end of each news run, `deliver.ts` works out what is due (`select.ts`: the morning brief within 90 minutes of the chosen time, breaking news from the last three hours, at most three an hour, held in quiet hours except trades) and sends it with `web-push`.
- The news job reads subscriptions through token-checked functions (`push_targets`, `push_claim`, `push_sent`) with `BRIEF_WRITE_TOKEN`.
- A device whose push service answers 404 or 410 is removed.
- The service worker (`src/features/pwa/service-worker.js`) shows each push and opens its page when tapped.
