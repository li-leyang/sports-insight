# User guide

Everything is behind sign-in, and only invited emails can create an account.
The site opens in English; one tap on **中文** switches everything to Chinese.
Every game also shows its tip-off in Beijing time, and the Chinese site shows temperatures in Celsius.

## Today

- **My day** has the next covered game with a countdown, Beijing time, the arena and its weather, today's flight and hotel, and what is coming up.
- The brief has **Top stories**, **Commentators**, **Injuries**, **Trades & signings**, **Last night's best** (by Game Score), **Worth a listen** and **NBA on X trends**.
- A story is one headline however many outlets have it, with the others beside it and who reported it first.
- Trades and signings are labeled **Official**, **Reported by Shams**, **Per Marc Stein** (any other credited insider) or **Rumor** (nobody credited).
- A fresh big trade gets a **Trade take** card by Gemini, marked as AI opinion.
- Stories about teams in the games covered in the next three days rank higher and say **Your game**.
- The brief refreshes every 15 minutes, in the background when Today is opened and it is over five minutes old, or with the ↻ button.
- How the brief is built is in [brief.md](brief.md).

## Prep

- The **Prep** tab centers on the next covered game (or one picked), with the next games as tiles showing each prep's state.
- Pick the monologue length, scene and tone, and the interviewees, and add first-hand notes.
- The AI writes a Chinese research brief with sources, a timed monologue, and five English questions per interviewee.
- When either team traded or signed someone in the last two weeks, the brief analyzes the move.
- Each part has a **Copy** button, and links the research didn't find are marked **unverified**.
- **Milestones and records** lists, for both teams' players, what is within reach in the game: the next round number of career points, rebounds, assists, threes, steals, blocks and games; all-time ranks they could pass; active streaks; career highs they could match ([data.md](data.md#milestones)).
  Each line says how likely it is, what it is measured from (the totals, the last 10 games, the list it ranks on) and when ESPN was read; Today's next game shows the first two.
- Each person can write 5 preps an hour and 20 a day.
- Finished games' preps are in the archive, searchable by team and read only.
- Details in [prep.md](prep.md).

## Post-game interviews

- The **Post-game** tab lists your games: the ones on now, the next ones with their tip-off, and finished interviews under Done.
- Each game's workspace (from the tab, the game page or the Prep tab's next-game card) works from tip-off to after the interview, phone first.
- Pick the team you interview, and change it until the final; tick up to 3 players a team, on either team, from those who have played (one who then sits is marked 未上场).
- Jot sideline notes, stamped with the game clock, from the box that stays on top.
- **Milestone alerts** follow the live box score with every check of the game: round numbers reached, all-time names passed or tied, season and career highs tied or broken, streaks kept going or ended, and what is close.
- One press of **Write questions** writes 5 or 6 tailored English questions, each with its angle in Chinese, for every ticked player and each team, in one model call; nothing is written until you press.
- Clear steps at the top: pick players (3 a team), send them to PR in one tap (the list is copied for your message), PR confirms, the interview; each step can be opened again at any time.
- When PR confirms a player, his questions are written at once, put first and marked 本场采访, and he is shown at the top with his team, the score and the moment; in a close game PR can confirm one on each team.
- At the end of Q3, 5:00 and 2:00 left in Q4, overtime and the final, questions are written by themselves: for both teams' players when the margin is 8 or less, otherwise for the team ahead; the 2 newest of each are kept.
- Tick the questions to ask; the interview summary lists them by team and player with the moment and score, keeps them when their set is replaced, and copies as clean text.
- Paste or record the answer for a natural Chinese translation, paragraph by paragraph next to the English; an answer the free quota turned away waits for a one-tap translation.
- The interview is done when you finish it, or by itself 2 hours after the final.
- Your own interview style, with examples, is set in **Profile**.
- Details in [postgame.md](postgame.md).

## Players, teams and stats

- Search any player or team in English or Chinese, including nicknames and Hong Kong and Taiwan team names.
- Search also finds about 5,800 former players; careers before about 1980 use Wikipedia's totals.
- Player pages: country flag, season numbers (regular season, playoffs or all, whole season or the last 3 to 20 games, with advanced stats), last five games, injury note, salary, news, awards and honors.
- Player pages also show when and how he joined his team (in the bio), every team he was with and how he arrived and left (draft, trade, draft-night trade, sign-and-trade, free agency, two-way and 10-day deals, waiver claims, re-signings), and for active players the career regular season and playoffs, team by team, with career highs and the game each came in.
  The moves come from ESPN's transaction notes (2001 on, with gaps), checked against his season rows and his draft (`src/features/players/career-path.ts`); a move no source records is left blank rather than guessed.
- Team pages: conference and division rank, last 10 games and streak, coaching staff, owners, payroll by season, transactions and playoff history.
- **Rankings** has every team and player, with column sets, team pickers, number filters and the last week's movement; filters are in the page address.
- **Records** has career leaders, single-game and team records, and whom active players have passed or are about to pass.
- **Salaries** ranks team payrolls and player salaries for the last five seasons; the current season follows ESPN's rosters.
- **Transactions** has the league's moves by day, filtered by year, month, team and tag; a trade is one item showing what each team gets, and the Chinese site writes the usual moves in Chinese.
- **Glossary** explains about 170 terms and tactics in both languages (`src/features/glossary/terms.ts`).

## Player notes

- Each player page has **My notes** (我的笔记), private to you: 喜好 (likes), 忌讳话题 (topics to avoid), 家庭背景 (family and background), 八卦备注 (gossip and notes) and 采访技巧 (interview tips).
- Each note has a date and an optional source link, and can be changed or deleted.
- **Player notes** (球员笔记, under More) lists every note by player, searchable by player name in English or Chinese, word or link, and filtered by kind.
- The game page, the Prep tab and the post-game workspace show your notes on both teams' players, with a link to all of them.
- Notes are stored in `player_notes` (migration `0033_player_notes.sql`), readable only by you while your email is allowlisted, and never sent to an AI model.
- Beside them, **Public reports** (公开报道) lists the player's off-court news from the last 60 days that the brief collected from ESPN, The Athletic, CBS Sports and Yahoo Sports, with outlet, date and link; Hoops Rumors and RealGM, which relay rumors, are left out.
  Chinese headlines are the brief's marked AI translations, with the English original a tap away.

## Trending

- NBA entries on the hot lists of Hupu, Douyin, Baidu, Toutiao, Bilibili, X (US), Google Trends (US) and Bluesky, plus r/nba when a Reddit app is set.
- Entries are tagged with the teams and players they name; the flame counts new NBA entries on the general lists.
- **Top trends** comes first: the trends that matter across all lists, the same story on several lists as one row, the first 10 shown (at most 4 from Hupu alone) and the rest behind "show more", each with an AI summary of what happened from the site's own news, injury, transaction and box score data ([data.md](data.md#top-trends)).
- Weibo, Zhihu, Kuaishou, Xiaohongshu, Threads and X's own trends API aren't included (sign-in only, paid or no public list).

## Calendar and trips

- Tap **Add games**, pick a team, then tap each game to cover.
- Travel days are added the day before arriving and the day after leaving; games in the same city a few days apart are one trip.
- Games in the home city (set in **Profile**) need no travel.
- Each day shows the weather; severe weather and US National Weather Service warnings are flagged, about two weeks ahead.
- For the next ten days, the cities of her covered games (from the day she travels there) and of her trips (every day of the trip) are checked for weather alerts: official National Weather Service warnings, and heavy snow, ice, storms, heavy rain, extreme heat or cold, strong winds and big temperature swings from the forecast.
  Each alert shows on its days and in the notifications bell, with why it matters on the road (flights cancelled, icy roads to the arena, what to pack); its notification opens the day.
- NBA key dates and Chinese and US holidays are shown, and each holiday set can be hidden.
- Tap a day, then **Add**, for an event, a travel day, a trip, or a flight on that day's trip; **Add event** and **Add trip** are in the header too.
- A trip's row in a day's details edits it, adds a flight or deletes it; a travel day's row moves it to another day, drops it (she drives, or stays on) or puts it back.
- Games in one city on a booked trip are one stay, however far apart: she doesn't fly home in between.
- Clashes are checked at each item's real time in its own time zone (a covered game takes from two hours before tip-off to an hour after the final; an event lasts to its end time, else an hour; a flight from an hour before departure to landing):
  - **Two cities in one day**: two covered games on a day in different cities.
  - **Two cities on one trip**: a booked trip whose games aren't all in its city; the Knicks and the Nets, or the Lakers and the Clippers, are one city.
  - **At the same time**: a game, event or flight while she is busy with another; an interview fits before tip-off or after the final, just not during the game.
  - **On a travel day**: an event on a day she spends getting somewhere.
- A clash shows on its days, is counted above the month, and its card says why and offers fixes: drop a game, change or delete the event, travel on another day, shorten the trip, or split it in two with a travel day between the cities; **Keep it** keeps it knowingly, with **Undo**.
- Adding a game, an event or a trip that clashes is refused with the reasons until **Add anyway** or **Save anyway**; the game picker marks the games that would clash before they are tapped.
- Events are interviews, team practices, other games she goes to without covering them, travel, NBA key days, personal or anything else.
- Drag the first or last day of a trip, a stay or an event to change its days (on a phone, hold the day first); clashes show as it moves, and one that clashes opens its form to save anyway.
- An event on a travel day her games call for takes that day: the form moves the travel to the day before or after (her pick, defaulting to arriving early for work there and leaving after something at home), or keeps both.
- How it works is in [calendar.md](calendar.md).
- **Trips** keeps flights and hotels with the trip city's weather.
- **Connect Gmail** imports booking emails from American, Delta, United, Southwest, Alaska, JetBlue, Marriott, Hilton, Hyatt and IHG; **Add from an email** takes a saved `.eml` file or pasted text.
- How imports work is in [travel.md](travel.md).

## Profile, social and notifications

- **Profile** keeps home city, name, phone, United MileagePlus and Marriott Bonvoy numbers (shown with a copy button in Trips), and the password.
- **Social** has a card each for Rednote, Instagram, Weibo and TikTok.
- The bell in the top bar lists what is new, unread first; an item is read once the mouse rests on it, it is tapped, or on a phone it has been in view in the open list for a moment, and **Mark all read** clears the rest.
  What has been read is kept with the account, so its dot is gone on every device.
- **Notifications** are turned on per device from Today or **Profile → Notification settings**: a morning brief (08:00 by default) and breaking news, with quiet hours (00:00 to 07:00 by default) that hold everything but trades.
- A story is pushed once, and at most three breaking pushes go out an hour.

## Signing in

- Sign in with email and password; only invited emails can.
- The first time, tap **Create account** and pick a password, then confirm the email.
- **Forgot password?** emails a link, which works on any device, to set a new password; an account made before passwords (with an emailed sign-in link) sets its first one the same way.
- Everything syncs between devices.

## Install the app

The site installs to the home screen for free, with no app store.

On iPhone or iPad:

1. Open [the site](https://sports-insight-delta.vercel.app) in Safari.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.
3. Open **NBA Insight** and sign in with email and password.
   The installed app keeps its own sign-in; a reset email's link opens in Safari, so set the password there, then sign in to the app with it.
   Notifications need the installed app and iOS 16.4 or later.

On Android:

1. Open [the site](https://sports-insight-delta.vercel.app) in Chrome.
2. Tap **Install** on Today's install card, **Install app** in the account menu, or Chrome's **Install app**.
3. Long-press the icon for shortcuts to Today, Calendar and Salaries.

The app always loads the live site, so updates arrive by themselves; an app left open offers **Reload** when a new version is out.

## Offline mode

Arenas often have no signal, so the app keeps what she needs for a game on the phone.

- On the Prep tab, the **Offline** card's **Save for offline** keeps the game's prep, the post-game tab and the game's post-game page with the questions and picks already written, the game page, both teams, every player on both rosters, and Today.
- Her next covered game saves by itself from 36 hours before tip-off, and again every few hours until it starts, so the copy stays fresh; **Update** saves it again now.
- The card lists what opens offline, and when it was saved.
- With no connection, the saved pages open as usual, under a banner "Offline mode - showing what was saved at 5:05 PM".
- Pages she opened recently open offline too.
- A page that was never saved shows the "You're offline" page, which links to the saved games and reloads once back online.
- Writing needs a connection: generating preps and questions, picking, notes and translations are turned off offline, with a note saying why.
- At most 3 games are kept, each until 2 days after tip-off, and recent pages for 7 days.
- Only the language she saved in is kept; switching language offline shows the offline page.
- Signing out, or another account signing in on the phone, deletes everything kept.
- A new version of the app saves the game again once online, so an old copy never stays.
