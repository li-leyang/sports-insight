# Post-game interviews

`src/features/postgame` helps a sideline reporter with the post-game interview.
It has its own tab, **Post-game** (`/postgame`), and a workspace per game (`/games/<id>/postgame`), linked from the tab, the game page and the Prep tab's next-game card.

## The tab

- The tab lists only her games (the ones she covers, from `getMyGames`), plus any game whose interview she opened in the last 3 days.
- **On now** lists the games from tip-off until the interview is done, each with the moment and the score, and opens its workspace.
- **Not started** lists her next 5 covered games with their tip-off, greyed out; each opens at tip-off.
- **Done** (`/postgame/archive`) lists finished interviews, like the Prep archive, with who finished it: her, or the app by itself.
- An interview is done when she presses **Finish the interview**, or by itself 2 hours after ESPN's final (the time of ESPN's "End Game" play).
- The app finishes interviews on the site's schedule (`auto-done.ts`, the `postgame` job of `/api/tick`), whether or not anyone has the page open, and an open workspace finishes it on its next check too.
- She can open an interview she finished again; one finished by itself stays finished.
- The tab reads the games again every minute, and when the phone comes back to it.
- On the phone the tab bar is Today, Calendar, Prep, Post-game and More; Players & Teams is under More.
- Every state is named in plain words, 未开始 / 进行中 / 已完成 (Not started / On now / Done), and each empty list says what to do next.

## The workspace

- The header names the game (Away @ Home) and its status, with links back to the tab and to the game page.
- Before tip-off it only says when it opens.
- **Which team** picks the team she interviews, and she can change it until the final; unset, it is the team ahead.
- At the final the team is the winner, and it can't be changed any more.
- Dual mode: in the last 5 minutes of Q4 or an overtime with the margin at 8 or less, both teams are prepared, and a banner says so.
- She ticks up to 3 players a team, on either team, with headshots and their live lines; the database holds the limit too (one row per slot, slots 1 to 3).
- Only players who have played are offered: in ESPN's box score with minutes, or a starter.
- A ticked player who then doesn't play stays ticked and is marked 未上场 (Hasn't played); no new set is written for him.
- Ticking writes nothing by itself.
- Her players are grouped by team, the interviewed team first, each team with its own team questions (for when PR assigns someone she didn't tick).

## PR's pick

- **PR 指定** (PR's pick) is a step of its own, in three parts shown at the top: 1 选球员, 2 发给 PR, 3 PR 确认.
- Each part has one main button: 去选球员 (go pick players), then 复制名单，发给 PR (copy the list for PR).
- The list is copied in English, for the team's PR: "Post-game interview request, GS @ PHX:", then each team's players, the interviewed team first.
- Once sent, the step says 已发给 PR，等待确认 (sent to PR, waiting for confirmation), and the sent list is saved, so it says so after a reload too.
- If she changes her players after sending, the step says the list changed, and offers to send it again.
- When PR answers, one tap on the player PR picked, on either team, marks him; he moves to the top, his team becomes the one she interviews, and the page reorders around him.
- **PR 换人了** (PR changed the pick) shows both teams' players again, and one tap switches the pick and the team.
- While the PR step needs her, **Write questions** stays a quiet button, so there is one obvious action at a time.
- Each set shows the moment and the score it was written at, and a badge: Latest, Score has moved, or Previous.
- Only the 2 newest sets of each player and each team are kept, and the one before is a tap away.
- The notes box stays on top while she scrolls; Enter saves a note, and the server stamps it with the game's period, clock and score.
- Notes are append only and weigh most in the questions.
- Each question has a check box: she ticks the ones she'll ask.
- Everything she taps is at least 44 pixels high and wide, and the questions and intents are in large type.

## Interview summary

- **采访汇总** (Interview summary) lists the ticked questions by team (the interviewed one first) and player (PR's pick first, then her players in order).
- Each has the question in English, its intent in Chinese, and the moment and score it was written at.
- **复制汇总** (Copy the summary) copies it all as clean text, to message PR or a producer.
- A bar at the bottom counts the ticked questions, with **看汇总** (See the summary).
- A ticked question is saved as a copy of its own, so it stays when its set is replaced and deleted by the keep-2 rule.
- Each can be removed from the summary, or unticked in its set.

## Writing the questions

- One press writes every ticked player's set and each prepared team's team set in one model call, keyed by player and team, and split into sets when saved.
- When the score, the period and the clock are all as they were for the newest sets, nothing is sent to the model: the page says 比分和时间都没变，问题已是最新 (the questions are up to date), with a quiet **仍然重新生成** (write them again anyway).
- The page checks ESPN's live game every 25 seconds (every 4 while a set is being written, and at once when the page comes back into view).
- At the key moments (the end of Q3, 5:00 and 2:00 left in Q4, 2:00 left and the end of each overtime, and the final) a check writes the questions by itself, in one run, in the background of the check (`after()`).
- At a key moment with the margin at 8 or less (a tie too), it writes for both teams' ticked players; otherwise only for the team ahead (the winner at the final).
- PR's pick is always written for, and team sets only for a team with a ticked player or a team set already.
- A key moment writes only what isn't current already (the no-op rule above), and is claimed once per game (a unique index).
- She can still press **Write questions** at any time.
- `q4_2min` replaced `q4_3min`; runs and sets from before keep their old moment.
- Under the button the page says how many runs she has left, in plain words (本小时还能生成 N 次); the translation and the transcription say the same.

## Questions

- `grounding.ts` builds the data the model sees, as tagged blocks: the game, the box scores (the full box of each team being prepared, the top 5 of the other, both teams' totals), key moments (`moments.ts`: lead changes, ties, biggest leads, scoring runs, points by period, the late plays, technicals and flagrants), her notes, and the players and teams to write for.
- `prompt.ts` holds the hard rules (only this data, never a new number, digits only), the default style (`default-style.ts`) and a fixed slot for her own style.
- Her style is edited in **Profile** (a description and up to 20 example questions with their situation and answer), stored in `interview_styles`, and never in the repo.
- Questions are in English, conversational and immediate, about feelings, moments and teammates, never X's and O's.
- They are asked by a neutral reporter: the player is "you", the team "you guys", "your team" or its name, never "we", "our", "us" or "ourselves" (a hard rule in the prompt).
- `voice.ts` checks it: a set with a question in the team's voice (those words, outside quoted speech) is asked for once more in the same run, and any question still in the team's voice is dropped.
- Each question's intent is in Simplified Chinese, for her to read at a glance.
- The answer is JSON in a schema (`schema.ts`), checked with zod: up to 10 sets, each naming its player or team, with 5 or 6 questions a set.
- A set the model left out is reported, and the others are still saved.
- Each number in a question that isn't in the data, in digits or in words, is marked for her to check before asking.

## Models and limits

- `provider.ts` names each task's chain of models, tried in order:
  - Questions: `gemini-3.5-flash-lite`, then `gemini-3.1-flash-lite`.
  - Translation: `gemini-helium`, then `gemini-3.5-flash-lite`, then `gemini-3.1-flash-lite`.
  - Transcription: `gemini-transcribe-1`, then `gemini-3.5-flash-lite`, then `gemini-3.1-flash-lite`.
- No third model for questions was found that this key can use in time: `gemini-2.5-flash-lite` isn't offered to new keys, and `gemini-3.5-flash` was too slow or busy.
- Override them with `POSTGAME_GEMINI_MODEL`, `POSTGAME_GEMINI_FALLBACK_MODEL`, `POSTGAME_TRANSLATE_MODEL`, `POSTGAME_TRANSLATE_FALLBACK_MODEL`, `POSTGAME_TRANSCRIBE_MODEL` and `POSTGAME_TRANSCRIBE_FALLBACK_MODEL`.
- A fallback setting is a comma separated list of models, or `none` for no fallback.
- Questions run with minimal thinking and a 20 second limit per model; a run for 6 sets usually takes 6 to 14 seconds.
- Each person can run 30 questions runs an hour and 80 a day, and 20 transcriptions and 20 translations an hour (60 a day each).
- A game takes about 5 to 8 questions runs (her own presses, each for both teams, plus the key moments' refreshes), and about 2 more per overtime.
- When the shared free tier is busy or out of quota for now, the run is given back and the page says when to try again.
- When every model is out of the day's free quota, the page says when it comes back, in her own time zone: 今天的免费额度已用完，北京时间下午 4 点恢复 (the quota resets at midnight Pacific time).
- A run turned away like this is given back too, and a pasted answer is kept, waiting, for a one-tap translation once the quota is back.
- From 30 minutes before tip-off until 2 hours after the final of a covered game, the brief's trade cards and the commentator takes wait, leaving these models' free quota to this tool ([live windows](brief.md#live-windows)).
- The free tier lets Google use what is sent, notes and answers included ([Gemini API terms](https://aistudio.google.com/docs/terms#data-use-unpaid)); the page says so.

## Translation

- After the interview she pastes the answer, or records it in the browser (Opus at about 32 kbps, up to 5 minutes).
- A recording is transcribed first (`POST /api/games/<id>/postgame/transcribe`), and she can fix the transcript.
- The translation (`POST /api/games/<id>/postgame/translate`) streams NDJSON, paragraph by paragraph, side by side with the English.
- Paragraphs go in numbered (`[[1]]`, `[[2]]`), in chunks of up to 6, and a chunk that comes back with a different count is written again by the next model, so the two sides never fall out of step.
- It is natural spoken Chinese, uses the site's Chinese names for the game's players and teams, and keeps numbers as given.
- Each paragraph and the whole translation can be copied, and translations are kept.
- An answer turned away by her hourly limit or by the free quota is kept as pending, listed under **Waiting to translate**, and translated in one tap later.

## Storage

- Migration `0019_postgame_interviews.sql` adds `postgame_sessions`, `postgame_shortlist`, `postgame_notes`, `postgame_runs`, `postgame_question_sets`, `postgame_translations` and `interview_styles`, each with row level security for the invite list and her own rows.
- Migration `0021_postgame_round_two.sql` reshapes them on a database that already has rows:
  - Sessions get the interview team, ESPN's end time, and done (when, and by her or by itself) in place of the phase; finished interviews stay finished.
  - Runs lose their team (one run writes for both teams), and a key moment is claimed once per game; earlier duplicate claims count as her own runs.
  - Question sets keep the 2 newest of each player and team, by a trigger, and the older ones already there are deleted once.
  - Translations can be pending.
  - `open_postgame_games` and `end_postgame_game` let the schedule finish interviews with the brief writer's token; they see only game ids and end times.
- Migration `0029_postgame_round_three.sql` adds, on a database that already has rows:
  - Sessions: when she sent her players to PR, and whom (`pr_sent_at`, `pr_sent_players`).
  - The `q4_2min` key moment (`q4_3min` stays allowed for earlier rows).
  - `postgame_picked_questions`: the questions she ticked, copied from their set with its moment and score, and no foreign key to the set, so a pick outlives it.
- Runs are started, finished and refunded through security definer functions that hold the limits.
- Before the migrations are applied, the page and the Profile card say they are needed, and nothing else changes.

## Tests

- Unit tests: `tests/unit/postgame-*.test.ts` and `espn-live.test.ts`.
- End to end: `tests/e2e/postgame.spec.ts` replays real games as if live, with `tests/e2e/mock-ai.mjs` standing in for ESPN's live summary (`ESPN_LIVE_BASE_URL`) and for Gemini.
