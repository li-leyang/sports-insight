# Data

## ESPN

- ESPN's endpoints are unofficial; all access lives in `src/lib/espn` (schemas, mappers, cached client), so only that folder changes if they do.
- Saved responses in `tests/fixtures/espn` catch shape changes in tests.

## Freshness

- Every data card has a stamp such as "Updated 3 min ago · ESPN" (`src/components/ui/freshness-stamp.tsx`), with the exact time in its tooltip.
- It shows when the numbers were read from their source: cached functions return the read time with the data (`getXFetched` in `src/lib/espn/client.ts`, `src/lib/freshness.ts`), so a cache hit keeps the original time.
- A card built from several sources shows the oldest read; data past its refresh schedule, or whose last refresh failed, shows amber.
- The slow shared-cache entries (league numbers, profiles, Records, this season's salaries, standings, search index) are kept warm every 30 minutes by the cache warming in `/api/tick` (see the [README](../README.md#vercel-schedule)), and `POST /api/warm` runs it by hand; a stale entry is served at once and refreshed in the background.

## Datasets table

- The [Datasets workflow](../.github/workflows/datasets.yml) reruns sync scripts on GitHub Actions and stores each file in the `datasets` table (migration `0017`) with `scripts/publish-datasets.mjs`.
- Daily at 10:30 UTC: records and team records; Mondays at 11:30 UTC: honors, playoff history, coaching staffs, owners and past transactions.
  The schedule's tick starts both ([Workflow dispatch](operations.md#workflow-dispatch)), with GitHub's own `schedule:` as a backup.
- Pages read the newer of the stored and the committed copy (`src/lib/datasets.ts`), so a job that is down only makes the data older; a failed sync is recorded and its stamp turns amber.
- Salaries are synced by hand from a home connection, since ESPN sends GitHub's runners an empty page, and are labeled as updated by hand.
- Basketball-Reference's contracts and the cap lines stay hand-synced, since there is no source the app may read on its own.
- To store files by hand: `node scripts/publish-datasets.mjs <files>` with `DATASET_WRITE_TOKEN`; `--failed "<reason>" <files>` records a failure.

## Generated data files

Scripts share helpers in `scripts/lib/`, cache Wikipedia pages in `.cache/`, and write `fetchedAt` (the oldest source read) into each file.

| File                                                | Script              | Source and notes                                                                                                                                               |
| --------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `players-zh.json`                                   | `sync:names`        | `players-zh-overrides.json` first, then Chinese Wikipedia (zh-cn), Wikidata, `players-zh-ai.json`; keeps players off every roster; lists players still missing |
| `player-countries.json`                             | `sync:countries`    | Wikidata: the country played for, then citizenship; the app falls back to ESPN                                                                                 |
| `player-honors.json`                                | `sync:honors`       | English Wikipedia infoboxes; the app adds ESPN's live awards                                                                                                   |
| `team-coaches.json`                                 | `sync:coaches`      | Wikipedia roster templates; Chinese names with gaps and fixes in `coaches-zh-ai.json`                                                                          |
| `team-owners.json`                                  | `sync:owners`       | Wikipedia infoboxes; stops on an owner field it can't read (`scripts/lib/owners.mjs`), `owners-zh-ai.json`                                                     |
| `social-accounts.json`                              | `sync:social`       | Wikidata Instagram, X and Weibo ids, and NBA.com team pages; ambiguous accounts are left out                                                                   |
| `players-all-time.json`, `players-former-wiki.json` | `sync:all-time`     | Wikidata players with an ESPN id, ranked by Wikipedia languages, and infoboxes for notable players                                                             |
| `nba-records.json`                                  | `sync:records`      | Wikipedia leader lists; double-doubles and flagrant fouls added up from ESPN since 2000-01                                                                     |
| `team-records.json`                                 | `sync:team-records` | Wikipedia team records, chosen by hand in `team-records-chosen.json`                                                                                           |
| `team-history.json`                                 | `sync:history`      | Each team's "List of seasons" page; checks one champion and a full bracket per season                                                                          |
| `transactions/<year>.json`                          | `sync:transactions` | ESPN's notes for the four finished years in the feed; `--year 2025` redoes one year                                                                            |
| `salaries/<end year>.json`                          | `sync:salaries`     | [ESPN NBA salaries](https://www.espn.com/nba/salaries), five seasons                                                                                           |
| `contracts.json`                                    | `sync:contracts`    | [Basketball-Reference payrolls](https://www.basketball-reference.com/contracts/), cached 12 hours                                                              |

- For the current season, players are placed on their current ESPN roster and `contracts.json` counts the cap the NBA's way (no two-way contracts, dead money stays with the waiving team).

## Hand-edited files

- `cap-levels.json`: each summer, add the new season's minimum salary, cap, tax line and aprons from the NBA's announcement ([2026-27](https://www.nba.com/news/nba-salary-cap-2026-27-season)).
- `nicknames.json`: nicknames by ESPN id, `en` for US fans, `zh` for Chinese fans, `zhAlt` for Hong Kong and Taiwan team names; a unit test checks every id.
- `nba-key-dates.json`: each summer, copy the next season's dates from the NBA's [key dates page](https://www.nba.com/news/key-dates).
- `historical-teams-zh.json`: Chinese names of former franchises.
- `*-ai.json`: AI-translated Chinese names that fill gaps the sources leave.

## Box scores

- Last-few-games, playoff and advanced numbers are computed from every finished game's box score, kept in the `box_scores` table (migration `0008`).
- Anyone signed in can read it; only `add_box_scores` with `BOX_SCORE_TOKEN` (hash in `private.box_score_writers`) can add games, and nothing can change them.
- Without the token the app still works, fetching box scores from ESPN without saving them.
- Missing games are fetched after the response (`after()`), so a page never waits on ESPN.
- Finished tables are in the shared cache (`'use cache: remote'`), keyed by the saved games, so a new game shows from the next check.
- A player page reads only that player's games, through the GIN index on `player_ids` (migration `0010`).
- Each box score carries what `src/lib/espn/plays.ts` reads from the play-by-play: lineups, garbage time (as [Cleaning the Glass](https://cleaningtheglass.com/stats/guide/garbage_time) defines it) and stints; a game whose plays don't add up is kept without them.
- The player profile leaves garbage time out and rates defense half by the box score and half by RAPM (`src/features/stats/rapm.ts`).

## Milestones

`src/features/milestones` works out milestones and records for the players in a game: `model.ts` is the math (unit tested in `tests/unit/milestones-model.test.ts`), `api.ts` the reads, `describe.ts` the words.

- Regular season only, as ESPN's career numbers and the all-time lists count it: playoff, play-in and preseason games, the NBA Cup final and All-Star games are never added, and those games show no milestones.
- A player's total before a game is ESPN's career total through last season plus this season's games before it from his game log: ESPN's season totals lag the log by a game or two after a game, and this game is never counted twice.
  When the season's totals and the log don't add up, each line says to check before quoting.
- Career highs and streaks come from every season's game log (ESPN's `gamelog?season=`, kept for weeks in the shared cache); ESPN's logs for some older seasons miss a few games, so a career high then says it may be higher, and a streak stops at such a season as "at least".
- Streaks count only games he played, across seasons: 20+, 30+ or 10+ points, 10+ rebounds or assists, double- and triple-doubles, 3+ threes, a made three.
- Within reach: he has had at least the number needed in one of his last 10 games ("possible"), or his average over them is at least that ("likely"); under 3 recent games, his career average.
- All-time ranks use the Records page's lists (Wikipedia, with active players live from ESPN); a name ahead who is still active is flagged, since his total can move.
- During a game the post-game page's checks add the live box score to each player's cached baseline; nothing new is scheduled.
- No model writes any of it; the prep's grounding gets the same lines.

## Trending

- Hot lists are read from each platform's public page or feed (`src/features/trending/sources.ts`) with a plain `sports-insight-trending/1.0` User-Agent, at most once a minute.
- r/nba needs `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET`, since Reddit refuses its public feeds to servers.
- NBA entries are found by names (`match.ts`, `terms.ts`); names that are everyday words or another sport's ("火箭", "Heat") only count next to a second NBA name.
- A Hupu-style "Shams：..." title is split into the speaker and what was said; a player named only as the speaker isn't what the entry is about.

### Top trends

The Trending page opens with the trends that matter, ranked and explained by the news job on each scheduled run (`src/features/trending/digest.ts`, `src/features/brief/trend-summary.ts`, `trend-job.ts`), stored in `brief_state` under `trend-digest`.
Page views only read that row: no hot list, no model.

- Each entry gets a kind (trade, move, injury, record, game, controversy, award, other) and a tone (a reporter's or official account's news, someone's commentary, chatter such as polls, questions, birthdays and memes) from its words.
- It is grounded in the site's own sources: the brief's stories of the last two days (ESPN news and the outlets' headlines with their Chinese translations, injury changes, transactions) and the last day and a half's games with their box scores.
  An entry matches an event about the same players (or, naming only teams, the same teams and kind), never one of an incompatible kind, and chatter that says nothing of what happened matches none.
- Events about the same thing are one family: a trade, its grades and the buyout talk after it; a game, its records and an injury in it.
  Entries of one family are one trend, as are entries with the same words on two lists, unexplained news about the same player, and a name alone on X with the trend whose main player he is.
- A trend's score adds its heat (its place on each list, Hupu's reply count, how many lists have it; a general list counts more than an NBA board), who it is about (fame by Wikipedia editions, Chinese players counted as stars), its kind and tone, and whether the sources explain it.
  Chatter, and anything scoring under 30, is low-signal: never among the first, and last in the rest.
- The page shows the first 10, at most 4 of them on Hupu alone, and the rest behind "show more"; each list's own card shows its first 5.
- Each trend keeps its original words (the hottest entry's title, the other entries a tap away) and every list it is on.

### Trend summaries

- The first 20 trends that the sources explain get one or two sentences in Chinese and English on what happened, marked "AI 摘要" / "AI summary".
- Gemini 3.5 Flash-Lite writes them, falling back to 3.1 Flash-Lite, all due trends in one request: at most one request a scheduled run (every 15 minutes) while one of the first 10 waits, one an hour when only the rest do, and 40 a day (Pacific): in practice 10 to 30 a day.
- A summary is written again only when its trend is new or the facts behind it change (a hash of them); a trend refused twice on the same facts goes without.
- Answers are refused unless the Chinese is Chinese, each is one or two sentences (at most 90 and 280 characters), every number is in the facts, and every player and team named is named as the site writes them (`src/i18n/names.ts`, `player-names.ts`).
- A trend nothing explains, or one the model says the facts don't explain, says so ("本站来源暂无相关报道，上榜原因尚不明确。") instead of guessing.
- During a [live window](brief.md#live-windows) nothing is asked; the digest is still stored and the first run after the window catches up.
