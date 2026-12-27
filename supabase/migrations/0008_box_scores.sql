-- Box scores of finished NBA games, read from ESPN: every player's and team's line, for last-N-game windows
-- and advanced stats (usage, ratings, pace, Four Factors). Public NBA data, so anyone with the app's
-- publishable key may read it; only holders of a box-score token may add to it, through add_box_scores.

create table public.box_scores (
  -- ESPN event id.
  game_id text primary key check (game_id ~ '^[0-9]{1,20}$'),
  -- Tip-off (UTC).
  played_at timestamptz not null,
  -- Season end year (2027 for 2026-27) and ESPN season type: 2 regular season, 3 playoffs.
  season smallint not null check (season between 1947 and 2100),
  season_type smallint not null check (season_type in (2, 3)),
  -- Teams and players, as written by the app (src/lib/nba/types.ts BoxScore).
  data jsonb not null,
  added_at timestamptz not null default now()
);

create index box_scores_season on public.box_scores (season, season_type, played_at desc);

alter table public.box_scores enable row level security;
create policy "anyone can read box scores" on public.box_scores for select to anon, authenticated using (true);
grant select on public.box_scores to anon, authenticated;
grant all on public.box_scores to service_role;

-- Hashes (SHA-256, hex) of the tokens allowed to add box scores. Not reachable through the API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.box_score_writers (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  note text,
  created_at timestamptz not null default now()
);

-- Adds or replaces box scores, given a valid token. `games` is a JSON array of
-- { game_id, played_at, season, season_type, data }.
create or replace function public.add_box_scores(token text, games jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  added integer;
begin
  if not exists (
    select 1 from private.box_score_writers w
    where w.token_sha256 = encode(sha256(convert_to(token, 'UTF8')), 'hex')
  ) then
    raise exception 'not allowed to add box scores' using errcode = '42501';
  end if;
  if jsonb_typeof(games) <> 'array' or jsonb_array_length(games) > 500 then
    raise exception 'games must be an array of at most 500' using errcode = '22023';
  end if;
  insert into public.box_scores (game_id, played_at, season, season_type, data)
  select g ->> 'game_id', (g ->> 'played_at')::timestamptz, (g ->> 'season')::smallint,
         (g ->> 'season_type')::smallint, g -> 'data'
  from jsonb_array_elements(games) g
  on conflict (game_id) do update
    set played_at = excluded.played_at, season = excluded.season, season_type = excluded.season_type,
        data = excluded.data, added_at = now();
  get diagnostics added = row_count;
  return added;
end;
$$;

revoke all on function public.add_box_scores(text, jsonb) from public;
grant execute on function public.add_box_scores(text, jsonb) to anon, authenticated;
