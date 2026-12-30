# Pregame prep

`src/features/prep` writes the pregame broadcast prep, shown on the **Prep** tab and each game page.

- `provider.ts` is the one place that picks the provider and names the models; `writers/gemini.ts` and `writers/claude.ts` call them through `src/lib/gemini` and `src/lib/anthropic`.
- Provider: Gemini when `GEMINI_API_KEY` is set, Claude when only `ANTHROPIC_API_KEY` is; with both, `PREP_MODEL_PROVIDER` (`gemini`, the default, or `claude`) decides.
- Models: `PREP_GEMINI_MODEL` (default `gemini-helium`), `PREP_GEMINI_FALLBACK_MODEL` (default `gemini-3.5-flash-lite`, `none` for none) and `PREP_CLAUDE_MODEL` (default `claude-opus-5-5`).
- Without either key, the page says no model is set up.

## Gemini (free tier)

- Flash-Lite takes over when Helium is busy or out of free quota (limits are per model).
- The free tier is per Google Cloud project, so everyone shares it; when it runs out, the page says when to try again and the run doesn't count against the person's limit.
- Grounding with Google Search isn't free, so on the free tier the prep is written from the site's data and the notes only, and the page says it had no web search.
- On a paid project the same code asks for Google Search, lists the grounding pages as sources and checks links against them.
- The free tier lets Google use prompts and answers to improve its products ([Gemini API terms](https://aistudio.google.com/docs/terms#data-use-unpaid)); the form says so.

## Claude

- Adaptive thinking at medium effort, server-side `web_search` and `web_fetch` (kept off `stats.nba.com` and `spotrac.com`), citations, prompt caching and server-side fallback.

## Prompt and data

- `prompt.ts` holds the producer's template as the system prompt, one version per way of researching (Claude's tools, Google Search, or none).
- The user message carries the game, the form, the notes (as data, never instructions) and the site's data (`grounding-data.ts`: records, ranks, form, rest, rosters with Chinese names, injuries, transactions, season series, milestones).
- For either team's trades and signings of the last two weeks, `moves-data.ts` adds each move's status and who broke it, the outlets' words, contracts and both payrolls against the cap lines.

## Streaming, storage and limits

- `POST /api/games/<id>/prep` streams NDJSON events (`events.ts`) and saves the text in order every few seconds.
- It has `maxDuration` 300 and stops writing at 270 seconds, saving a partial prep marked as out of time; the run finishes even if the page is closed.
- Migration `0013_pregame_preps.sql` adds `pregame_preps` (each person sees only their own) and `pregame_prep_runs`.
- `start_pregame_prep` takes one of the person's 5 runs an hour and 20 a day in one locked transaction; `refund_pregame_prep_run` gives a run back only when the provider turned it away with nothing written.
