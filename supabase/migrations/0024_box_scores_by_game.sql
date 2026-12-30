-- Reading a season's box scores a page at a time, each page only its own rows.
--
-- The app reads a season in pages of 200 games, each starting after the last one's final game id
-- (src/features/boxscores/store.ts, readAll). This index matches that read exactly (the season and type, in
-- game id order), so Postgres walks it from the last id and reads, decompresses and sends just the page.
-- Without it the primary key serves the order and the season is filtered out row by row, which still works but
-- gets slower as older seasons pile up. (Pages used to start at an offset, which made every page sort and
-- decompress the whole season, and a few reads at once ran past the statement timeout.)
create index if not exists box_scores_season_game on public.box_scores (season, season_type, game_id);

analyze public.box_scores;
