# Pregame prep

`src/features/prep` writes the pregame broadcast prep, shown on the **Prep** tab and each game page.

- `provider.ts` is the one place that picks the provider and names the models; `writers/gemini.ts` and `writers/claude.ts` call them through `src/lib/gemini` and `src/lib/anthropic`.
- Provider: Gemini when `GEMINI_API_KEY` is set, Claude when only `ANTHROPIC_API_KEY` is; with both, `PREP_MODEL_PROVIDER` (`gemini`, the default, or `claude`) decides.
- Models: `PREP_GEMINI_MODEL` (default `gemini-helium`), `PREP_GEMINI_FALLBACK_MODEL` (default `gemini-3.5-flash-lite`, `none` for none) and `PREP_CLAUDE_MODEL` (default `claude-opus-5-5`).
- Without either key, the page says no model is set up.

## Gemini (free tier)

- Flash-Lite takes over when Helium is busy or out of free quota (limits are per model).
- The free tier is per Google Cloud project, so everyone shares it; when it runs out, the page says when to try again and the run doesn't count against the person's limit.
- Grounding with Google Search isn't on the free tier for the models that write (Helium, 3.5 and 3.1 Flash-Lite), so on the free tier the prep is written from the site's data and the notes only, and the page says it had no web search.
  Its facts are then checked on the web (see [Fact check](#fact-check)).
- On a paid project the same code asks for Google Search while writing, lists the grounding pages as sources and checks links against them.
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

## Fact check

Once a prep is written, `src/features/prep/verify` checks its facts, and the page marks each claim as 已核实 (verified), 未核实 (unverified) or 与资料冲突 (in conflict).

1. A model without the web (`PREP_CHECK_MODELS`, default Gemini 3.5 Flash-Lite, then 3.1 Flash-Lite) lists the prep's factual claims (at most 24) and holds each against the site's data (`claims.ts`).
   The site's numbers are computed from ESPN and win: a claim that contradicts them is corrected in the prep from them (where its words occur once), and listed with what it said before.
2. The claims the site's data can't settle (at most 8: news, injuries, quotes, storylines, records) go to Google Search (`search.ts`), with `PREP_SEARCH_MODEL`.
   A web page never overrides a computed stat: those claims are never sent.
3. The result is saved on the prep (`pregame_preps.verification`, migration `0035_prep_web_check.sql`), and shown in the text (each claim underlined, with its status and number) and in full under the prep.

- The check runs by itself when the tab that wrote the prep opens it (`POST /api/games/<id>/prep/<prep>/verify`, NDJSON events); any prep can be checked again from its page.
- Nothing is asked twice: a check whose prep text, site data and models are unchanged is answered from the saved one, and the Google Search step is reused while its claims are the same.

### Google Search on the free tier

- On the free tier, the only current models that may use Grounding with Google Search are the Live models ([pricing](https://aistudio.google.com/docs/pricing)); Gemini 2.5 Flash-Lite, the last REST model with free grounding, is closed to new keys.
  So the default search model is Gemini Live 1 (`gemini-live-1`), over the Live API (a WebSocket, `src/lib/gemini/grounded.ts`).
- It answers in speech only: the check asks for audio with its transcript (`outputAudioTranscription`) and keeps the transcript.
  Its grounding has the searches and Google's Search Suggestions, but no page links, so its lines name their outlet and date in the text.
- Any other model (`PREP_SEARCH_MODEL=gemini-3.5-flash-lite`, on a paid project) is asked over REST, and each line also lists the pages its grounding supports.
- The free tier allows 20 grounded requests a day for Gemini Live 1, per Google Cloud project, so the site allows 20 web checks a day for everyone (`prep_web_checks`, `WEB_CHECKS_PER_DAY`), shown under the prep form.
  When they are used up, or Google turns a check away for quota (then none for that person for 10 minutes), or the search fails, the claims are checked against the site's data only and the page says 未联网核实 (not checked on the web) and why.

### Google's terms for grounded results

[The Gemini API terms](https://aistudio.google.com/docs/terms) set how grounded results may be shown:

- With their Search Suggestions, to the person who asked: the suggestions (`searchEntryPoint.renderedContent`) are shown right under the grounded lines, exactly as Google sends them, in a shadow root so their styles and the site's stay apart; each prep is only ever shown to its owner.
- Unmodified, with nothing mixed in: the grounded lines are shown as the model wrote them, together, apart from the site's own data checks; they never rewrite the prep (only the site's data corrects it).
- No interstitials: suggestions and source links go straight to Google or the page.
- Stored only to show her own history (up to two years are allowed), never shared, analyzed or reused for anyone else.
- Suggestions that carry anything that could run script are not rendered (they never should); the searches are shown as plain Google links instead.
