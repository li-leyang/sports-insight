# Post-game interviews

`src/features/postgame` helps a sideline reporter with the post-game interview: the **Post-game** page of each game (`/games/<id>/postgame`), linked from the game page and from the Prep tab's next-game card.

## How it works

- She shortlists up to 3 players per team for PR, with headshots and their live lines; the database holds the limit too (one row per slot, slots 1 to 3).
- The notes box stays on top while she scrolls; Enter saves a note, and the server stamps it with the game's period, clock and score.
- Notes are append only and weigh most in the questions.
- The page checks ESPN's live game every 25 seconds (every 4 while a set is being written, and at once when the page comes back into view).
- Each check can start the questions for a checkpoint the game just reached: the end of Q3, 5:00 and 3:00 left in Q4, 2:00 left and the end of each overtime, and the final.
- There is no schedule: the checkpoints are written while her page is open, in the background of the check that saw them (`after()`), once per team and checkpoint (a unique index claims it).
- Interviews are for the winning team, so a checkpoint is written for the team ahead.
- Dual mode: in the last 5 minutes of Q4 or an overtime with the margin at 8 or less, both teams are written for, and a banner says so.
- After the final, only the winner's sets show; the other team's are kept, folded.
- Each team's run is one model call: a 5 or 6 question set for each shortlisted player and a team fallback set for a late PR confirmation, each question with its intent.
- When PR confirms a player, his latest set shows at once and a fresh one is written with the latest numbers; **Generate now** writes one on demand.
- She ticks the questions she'll ask (usually 3 or 4), in order, and copies them.
- Every set is kept with the checkpoint, model and a snapshot of the score, and older ones are a tap away.

## Questions

- `grounding.ts` builds the data the model sees, as tagged blocks: the game, the box score (the team's full box, the opponent's top 5, both teams' totals), key moments (`moments.ts`: lead changes, ties, biggest leads, scoring runs, points by period, the late plays, technicals and flagrants), her notes and the players asked for.
- `prompt.ts` holds the hard rules (only this data, never a new number, digits only), the default style (`default-style.ts`) and a fixed slot for her own style.
- Her style is edited in **Profile** (a description and up to 20 example questions with their situation and answer), stored in `interview_styles`, and never in the repo.
- Questions are in English, conversational and immediate, about feelings, moments and teammates, never X's and O's.
- The answer is JSON in a schema (`schema.ts`), checked with zod: 5 or 6 questions a set, a team set, one set per player asked for.
- Each number in a question that isn't in the data, in digits or in words, is marked for her to check before asking.

## Models and limits

- `provider.ts` names the models: questions use `gemini-3.5-flash-lite` then `gemini-3.1-flash-lite`, translation `gemini-helium` then `gemini-3.5-flash-lite`, transcription `gemini-transcribe-1` then `gemini-3.5-flash-lite`.
- Override them with `POSTGAME_GEMINI_MODEL`, `POSTGAME_GEMINI_FALLBACK_MODEL`, `POSTGAME_TRANSLATE_MODEL`, `POSTGAME_TRANSLATE_FALLBACK_MODEL`, `POSTGAME_TRANSCRIBE_MODEL` and `POSTGAME_TRANSCRIBE_FALLBACK_MODEL` (`none` for no fallback).
- Questions run with minimal thinking and a 12 second limit per model, usually in 3 to 9 seconds.
- Each person can run 30 question sets an hour and 80 a day, and 20 transcriptions and 20 translations an hour (60 a day each).
- A game takes about 7 question runs (Q3 end, Q4 5:00 and 3:00, once more for each in dual mode, the final and PR's pick), plus about 4 per overtime.
- When the shared free tier is out of quota or busy, the run is given back and the page says when to try again.
- From 30 minutes before tip-off until 2 hours after the final of a covered game, the brief's trade cards and the commentator takes wait, leaving these models' free quota to this tool ([live windows](brief.md#live-windows)).
- The free tier lets Google use what is sent, notes and answers included ([Gemini API terms](https://aistudio.google.com/docs/terms#data-use-unpaid)); the page says so.

## Translation

- After the interview she pastes the answer, or records it in the browser (Opus at about 32 kbps, up to 5 minutes).
- A recording is transcribed first (`POST /api/games/<id>/postgame/transcribe`), and she can fix the transcript.
- The translation (`POST /api/games/<id>/postgame/translate`) streams NDJSON, paragraph by paragraph, side by side with the English.
- Paragraphs go in numbered (`[[1]]`, `[[2]]`), in chunks of up to 6, and a chunk that comes back with a different count is written again by the next model, so the two sides never fall out of step.
- It is natural spoken Chinese, uses the site's Chinese names for the game's players and teams, and keeps numbers as given.
- Each paragraph and the whole translation can be copied, and translations are kept.

## Storage

- Migration `0019_postgame_interviews.sql` adds `postgame_sessions`, `postgame_shortlist`, `postgame_notes`, `postgame_runs`, `postgame_question_sets`, `postgame_translations` and `interview_styles`, each with row level security for the invite list and her own rows.
- Runs are started, finished and refunded through security definer functions that hold the limits.
- Before the migration is applied, the page and the Profile card say it is needed, and nothing else changes.

## Tests

- Unit tests: `tests/unit/postgame-*.test.ts` and `espn-live.test.ts`.
- End to end: `tests/e2e/postgame.spec.ts` replays real games as if live, with `tests/e2e/mock-ai.mjs` standing in for ESPN's live summary (`ESPN_LIVE_BASE_URL`) and for Gemini.
