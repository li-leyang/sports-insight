-- Finding one player's games without reading a whole season of box scores.
--
-- A player page needs only the games that player played in: a few dozen rows, against hundreds in a season.
-- `player_ids` lists everyone in a box score (kept up to date by Postgres from `data`), and its GIN index
-- answers "games with this player" (`player_ids @> '["3112335"]'`) directly. Indexing the ids alone keeps
-- the index small; indexing all of `data` would index every number in every box score too.
alter table public.box_scores
  add column if not exists player_ids jsonb
  generated always as (jsonb_path_query_array(data, '$.teams[*].players[*].id')) stored;

create index if not exists box_scores_player_ids on public.box_scores using gin (player_ids jsonb_path_ops);

analyze public.box_scores;
