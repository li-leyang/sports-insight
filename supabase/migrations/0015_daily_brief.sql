-- The Today brief: news from ESPN and a few RSS feeds, clustered into stories, ESPN's injury list and how it
-- changes, last night's best lines, and new podcast and video episodes. Written on a schedule by the app
-- (src/features/brief/ingest.ts) with a brief token, through the functions below; read by signed-in, allowlisted
-- people only. Pages read these rows and never ask the sources themselves.

-- One item from one source: an article, a wire item, an ESPN transaction note or an injury status change.
create table public.news_items (
  -- "<source>:<id at the source>", e.g. "espn:50905088", "hoopsrumors:503441".
  id text primary key check (length(id) between 3 and 300),
  -- The source's key in src/features/brief/sources.ts.
  source text not null check (source ~ '^[a-z0-9-]{2,40}$'),
  -- news, recap, preview, video, transaction, injury.
  kind text not null check (kind in ('news', 'recap', 'preview', 'video', 'transaction', 'injury')),
  -- trade, signing, release, extension, injury, suspension, offcourt, game, other.
  topic text not null check (topic in ('trade', 'signing', 'release', 'extension', 'injury', 'suspension', 'offcourt', 'game', 'other')),
  title text not null check (length(title) between 1 and 500),
  summary text check (length(summary) <= 2000),
  url text check (url ~ '^https://'),
  published_at timestamptz not null,
  byline text check (length(byline) <= 200),
  -- Who broke it, when the item credits someone ("Shams Charania", "ESPN").
  reporter text check (length(reporter) <= 200),
  -- Behind a paywall (The Athletic): only the title and dek are kept.
  paywalled boolean not null default false,
  -- ESPN player and team ids it is about, most important first.
  players text[] not null default '{}',
  teams text[] not null default '{}',
  -- The ESPN event it recaps or previews.
  game_id text check (game_id ~ '^[0-9]{1,20}$'),
  -- ESPN's full text of a free story, kept 30 days for later phases (quotes, the Chinese brief).
  body text check (length(body) <= 100000),
  added_at timestamptz not null default now()
);

create index news_items_published on public.news_items (published_at desc);

-- Items about the same thing, shown as one headline with every outlet beside it.
create table public.stories (
  -- The id of its anchor (an ESPN transaction, an injury change, a game) or of its first item.
  id text primary key check (length(id) between 3 and 300),
  topic text not null,
  -- report: only reported so far; official: an ESPN transaction or injury report says so.
  status text not null check (status in ('report', 'official')),
  -- The item whose title is shown (the heaviest source's).
  headline_id text not null,
  players text[] not null default '{}',
  teams text[] not null default '{}',
  game_id text,
  first_at timestamptz not null,
  last_at timestamptz not null,
  -- Who broke it: the first item's reporter, else its outlet.
  first_reporter text,
  outlets smallint not null default 1,
  -- The rank before the reader's own boosts and the age decay (src/features/brief/rank.ts), and its parts.
  score real not null default 0,
  heat jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

create index stories_last on public.stories (last_at desc);

create table public.story_items (
  story_id text not null references public.stories (id) on delete cascade,
  item_id text not null references public.news_items (id) on delete cascade,
  primary key (story_id, item_id)
);

create index story_items_item on public.story_items (item_id);

-- ESPN's injury list as last read: one row per listed player.
create table public.injury_snapshots (
  player_id text primary key check (player_id ~ '^[0-9]{1,20}$'),
  team_id text not null,
  name text not null,
  status text not null,
  -- Body part, detail and side, as ESPN writes them ("Knee", "Sprain", "Left").
  injury text,
  detail text,
  side text,
  return_date date,
  comment text,
  -- When ESPN last updated the entry, and when we read it.
  reported_at timestamptz,
  fetched_at timestamptz not null default now()
);

-- Every change between two reads: listed, status changed, or off the list (to_status null).
create table public.injury_changes (
  id bigint generated always as identity primary key,
  player_id text not null,
  team_id text not null,
  name text not null,
  from_status text,
  to_status text,
  injury text,
  comment text,
  changed_at timestamptz not null default now()
);

create index injury_changes_at on public.injury_changes (changed_at desc);

-- New episodes of the podcasts and YouTube channels in src/features/brief/sources.ts: links only.
create table public.media_episodes (
  id text primary key check (length(id) between 3 and 300),
  source text not null check (source ~ '^[a-z0-9-]{2,40}$'),
  kind text not null check (kind in ('podcast', 'video')),
  title text not null check (length(title) between 1 and 500),
  url text not null check (url ~ '^https://'),
  published_at timestamptz not null,
  duration_seconds integer check (duration_seconds >= 0),
  players text[] not null default '{}',
  teams text[] not null default '{}',
  added_at timestamptz not null default now()
);

create index media_episodes_published on public.media_episodes (published_at desc);

-- The best lines of finished games, from the saved box scores: Game Score and what stood out.
create table public.performances (
  game_id text not null check (game_id ~ '^[0-9]{1,20}$'),
  player_id text not null check (player_id ~ '^[0-9]{1,20}$'),
  team_id text not null,
  opponent_id text not null,
  played_at timestamptz not null,
  -- pts, reb, ast, stl, blk, fgm, fga, tpm, tpa, ftm, fta, tov, min; and the final score.
  line jsonb not null,
  game_score real not null,
  -- 40pts, 50pts, tripleDouble, 20-20, seasonHigh, careerHigh, efficient.
  flags text[] not null default '{}',
  primary key (game_id, player_id)
);

create index performances_played on public.performances (played_at desc);

-- What each scheduled or on-open run did, and the lock that keeps two from running at once.
create table public.brief_runs (
  job text primary key check (job ~ '^[a-z-]{2,30}$'),
  started_at timestamptz,
  finished_at timestamptz,
  ok boolean,
  -- Per source: when it was read, how many items, and the error if it failed.
  detail jsonb not null default '{}',
  -- When each section's data last changed or was confirmed, for the "Updated" lines.
  last_success_at timestamptz
);

-- Small values the page shows as they were last read: X's NBA trends.
create table public.brief_state (
  key text primary key check (key ~ '^[a-z-]{2,30}$'),
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Signed-in people on the allowlist may read all of it; nobody may write through the API.
do $$
declare
  t text;
begin
  foreach t in array array['news_items', 'stories', 'story_items', 'injury_snapshots', 'injury_changes',
                           'media_episodes', 'performances', 'brief_runs', 'brief_state'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "allowed people can read" on public.%I for select to authenticated
         using ((select public.is_email_allowed(auth.jwt() ->> ''email'')))',
      t
    );
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Hashes (SHA-256, hex) of the tokens allowed to write the brief. Not reachable through the API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.brief_writers (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  note text,
  created_at timestamptz not null default now()
);

create or replace function private.check_brief_writer(token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if token is null or not exists (
    select 1 from private.brief_writers w
    where w.token_sha256 = encode(sha256(convert_to(token, 'UTF8')), 'hex')
  ) then
    raise exception 'not allowed to write the brief' using errcode = '42501';
  end if;
end;
$$;

-- Starts a run of `job` unless one is going (started within `stale_seconds` and not finished) or one started
-- within `min_gap_seconds`. True when this caller got it; it must call finish_brief_run after.
create or replace function public.claim_brief_run(token text, job text, min_gap_seconds integer, stale_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  claimed integer;
begin
  perform private.check_brief_writer(token);
  insert into public.brief_runs (job) values (claim_brief_run.job) on conflict do nothing;
  update public.brief_runs r
    set started_at = now(), finished_at = null, ok = null
    where r.job = claim_brief_run.job
      and (r.started_at is null or r.started_at < now() - make_interval(secs => min_gap_seconds))
      and (r.finished_at is not null or r.started_at is null
           or r.started_at < now() - make_interval(secs => stale_seconds));
  get diagnostics claimed = row_count;
  return claimed = 1;
end;
$$;

create or replace function public.finish_brief_run(token text, job text, ok boolean, detail jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_brief_writer(token);
  update public.brief_runs r
    set finished_at = now(), ok = finish_brief_run.ok, detail = finish_brief_run.detail,
        last_success_at = case when finish_brief_run.ok then now() else r.last_success_at end
    where r.job = finish_brief_run.job;
end;
$$;

-- Adds or replaces items. `items` is a JSON array of news_items rows (without added_at).
create or replace function public.add_news_items(token text, items jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  added integer;
begin
  perform private.check_brief_writer(token);
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 1000 then
    raise exception 'items must be an array of at most 1000' using errcode = '22023';
  end if;
  insert into public.news_items (id, source, kind, topic, title, summary, url, published_at, byline, reporter,
                                 paywalled, players, teams, game_id, body)
  select i.id, i.source, i.kind, i.topic, i.title, i.summary, i.url, i.published_at, i.byline, i.reporter,
         coalesce(i.paywalled, false), coalesce(i.players, '{}'), coalesce(i.teams, '{}'), i.game_id, i.body
  from jsonb_populate_recordset(null::public.news_items, items) i
  on conflict (id) do update
    set kind = excluded.kind, topic = excluded.topic, title = excluded.title, summary = excluded.summary,
        url = excluded.url, published_at = excluded.published_at, byline = excluded.byline,
        reporter = excluded.reporter, paywalled = excluded.paywalled, players = excluded.players,
        teams = excluded.teams, game_id = excluded.game_id, body = coalesce(excluded.body, news_items.body);
  get diagnostics added = row_count;
  return added;
end;
$$;

-- Replaces the stories that end on or after `since` with `stories`, a JSON array of stories rows each with
-- an `items` array of item ids. Older stories stay as they were.
create or replace function public.replace_stories(token text, since timestamptz, stories jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  added integer;
begin
  perform private.check_brief_writer(token);
  if jsonb_typeof(stories) <> 'array' or jsonb_array_length(stories) > 2000 then
    raise exception 'stories must be an array of at most 2000' using errcode = '22023';
  end if;
  delete from public.stories s where s.last_at >= since;
  insert into public.stories (id, topic, status, headline_id, players, teams, game_id, first_at, last_at,
                              first_reporter, outlets, score, heat)
  select s.id, s.topic, s.status, s.headline_id, coalesce(s.players, '{}'), coalesce(s.teams, '{}'), s.game_id,
         s.first_at, s.last_at, s.first_reporter, s.outlets, s.score, coalesce(s.heat, '{}')
  from jsonb_populate_recordset(null::public.stories, stories) s
  on conflict (id) do update
    set topic = excluded.topic, status = excluded.status, headline_id = excluded.headline_id,
        players = excluded.players, teams = excluded.teams, game_id = excluded.game_id,
        first_at = excluded.first_at, last_at = excluded.last_at, first_reporter = excluded.first_reporter,
        outlets = excluded.outlets, score = excluded.score, heat = excluded.heat, updated_at = now();
  get diagnostics added = row_count;
  delete from public.story_items si
    where si.story_id in (select x ->> 'id' from jsonb_array_elements(stories) x);
  insert into public.story_items (story_id, item_id)
  select x ->> 'id', item
  from jsonb_array_elements(stories) x, jsonb_array_elements_text(x -> 'items') item
  where exists (select 1 from public.news_items n where n.id = item)
  on conflict do nothing;
  return added;
end;
$$;

-- Replaces the injury list with `snapshot` (injury_snapshots rows) and records `changes` (injury_changes rows).
-- A change keeps the `changed_at` it comes with: its story's item is named after it (injury:<player>:<at>).
create or replace function public.save_injuries(token text, snapshot jsonb, changes jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  added integer;
begin
  perform private.check_brief_writer(token);
  if jsonb_typeof(snapshot) <> 'array' or jsonb_typeof(changes) <> 'array' or jsonb_array_length(snapshot) > 2000 then
    raise exception 'snapshot and changes must be arrays' using errcode = '22023';
  end if;
  delete from public.injury_snapshots where true;
  insert into public.injury_snapshots (player_id, team_id, name, status, injury, detail, side, return_date, comment,
                                       reported_at)
  select s.player_id, s.team_id, s.name, s.status, s.injury, s.detail, s.side, s.return_date, s.comment,
         s.reported_at
  from jsonb_populate_recordset(null::public.injury_snapshots, snapshot) s
  on conflict (player_id) do nothing;
  insert into public.injury_changes (player_id, team_id, name, from_status, to_status, injury, comment, changed_at)
  select c.player_id, c.team_id, c.name, c.from_status, c.to_status, c.injury, c.comment,
         coalesce(c.changed_at, now())
  from jsonb_populate_recordset(null::public.injury_changes, changes) c;
  get diagnostics added = row_count;
  return added;
end;
$$;

create or replace function public.add_media_episodes(token text, episodes jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  added integer;
begin
  perform private.check_brief_writer(token);
  if jsonb_typeof(episodes) <> 'array' or jsonb_array_length(episodes) > 1000 then
    raise exception 'episodes must be an array of at most 1000' using errcode = '22023';
  end if;
  insert into public.media_episodes (id, source, kind, title, url, published_at, duration_seconds, players, teams)
  select e.id, e.source, e.kind, e.title, e.url, e.published_at, e.duration_seconds, coalesce(e.players, '{}'),
         coalesce(e.teams, '{}')
  from jsonb_populate_recordset(null::public.media_episodes, episodes) e
  on conflict (id) do update
    set title = excluded.title, url = excluded.url, published_at = excluded.published_at,
        duration_seconds = excluded.duration_seconds, players = excluded.players, teams = excluded.teams;
  get diagnostics added = row_count;
  return added;
end;
$$;

create or replace function public.save_performances(token text, perfs jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  added integer;
begin
  perform private.check_brief_writer(token);
  if jsonb_typeof(perfs) <> 'array' or jsonb_array_length(perfs) > 2000 then
    raise exception 'perfs must be an array of at most 2000' using errcode = '22023';
  end if;
  insert into public.performances (game_id, player_id, team_id, opponent_id, played_at, line, game_score, flags)
  select p.game_id, p.player_id, p.team_id, p.opponent_id, p.played_at, p.line, p.game_score,
         coalesce(p.flags, '{}')
  from jsonb_populate_recordset(null::public.performances, perfs) p
  on conflict (game_id, player_id) do update
    set line = excluded.line, game_score = excluded.game_score, flags = excluded.flags;
  get diagnostics added = row_count;
  return added;
end;
$$;

create or replace function public.set_brief_state(token text, key text, value jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_brief_writer(token);
  insert into public.brief_state (key, value) values (set_brief_state.key, set_brief_state.value)
  on conflict on constraint brief_state_pkey do update set value = excluded.value, updated_at = now();
end;
$$;

-- Drops what the brief no longer shows: article text after 30 days, items, stories, changes and episodes after
-- 60, performances after a season.
create or replace function public.prune_brief(token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_brief_writer(token);
  update public.news_items set body = null where body is not null and published_at < now() - interval '30 days';
  delete from public.stories where last_at < now() - interval '60 days';
  delete from public.news_items where published_at < now() - interval '60 days';
  delete from public.injury_changes where changed_at < now() - interval '60 days';
  delete from public.media_episodes where published_at < now() - interval '60 days';
  delete from public.performances where played_at < now() - interval '400 days';
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'claim_brief_run(text, text, integer, integer)', 'finish_brief_run(text, text, boolean, jsonb)',
    'add_news_items(text, jsonb)', 'replace_stories(text, timestamptz, jsonb)', 'save_injuries(text, jsonb, jsonb)',
    'add_media_episodes(text, jsonb)', 'save_performances(text, jsonb)', 'set_brief_state(text, text, jsonb)',
    'prune_brief(text)'
  ] loop
    execute format('revoke all on function public.%s from public', f);
    -- The token is the check; the app calls these with its publishable key.
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;

revoke all on function private.check_brief_writer(text) from public;

-- Everything the Today page shows, in one round trip, as the reader may see it (security invoker: the policies
-- above apply). Stories that moved since `stories_since` with their items (without article text), the injury list,
-- changes since `changes_since`, lines since `performances_since`, episodes since `media_since`, the runs and state.
create or replace function public.brief_view(
  stories_since timestamptz,
  changes_since timestamptz,
  performances_since timestamptz,
  media_since timestamptz
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'stories', coalesce((
      select jsonb_agg(to_jsonb(s) || jsonb_build_object('items', (
        -- A transaction's body is ESPN's notes, which the page renders in Chinese; a story's text is not shown.
        select coalesce(jsonb_agg(to_jsonb(n) - (case when n.kind = 'transaction' then 'added_at' else 'body' end)
                                  order by n.published_at), '[]')
        from public.story_items si join public.news_items n on n.id = si.item_id
        where si.story_id = s.id
      )) order by s.score desc)
      from public.stories s where s.last_at >= stories_since
    ), '[]'),
    'injuries', coalesce((select jsonb_agg(to_jsonb(i)) from public.injury_snapshots i), '[]'),
    'changes', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.changed_at desc)
      from public.injury_changes c where c.changed_at >= changes_since
    ), '[]'),
    'performances', coalesce((
      select jsonb_agg(to_jsonb(p) order by p.game_score desc)
      from public.performances p where p.played_at >= performances_since
    ), '[]'),
    'media', coalesce((
      select jsonb_agg(to_jsonb(m) order by m.published_at desc)
      from public.media_episodes m where m.published_at >= media_since
    ), '[]'),
    'runs', coalesce((select jsonb_agg(to_jsonb(r) - 'detail') from public.brief_runs r), '[]'),
    'state', coalesce((select jsonb_object_agg(b.key, jsonb_build_object('value', b.value, 'updated_at', b.updated_at))
                       from public.brief_state b), '{}')
  );
$$;

revoke all on function public.brief_view(timestamptz, timestamptz, timestamptz, timestamptz) from public;
grant execute on function public.brief_view(timestamptz, timestamptz, timestamptz, timestamptz) to authenticated;

-- What the ingest needs back: items since `items_since` (to make the stories again, without article text), the
-- injury list as last read, and each run's last sources (to skip a feed read minutes ago, and to send its ETag).
create or replace function public.brief_ingest_state(token text, items_since timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.check_brief_writer(token);
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(to_jsonb(n) - (case when n.kind = 'transaction' then 'added_at' else 'body' end))
                       from public.news_items n
                       where n.published_at >= items_since), '[]'),
    'injuries', (select jsonb_agg(to_jsonb(i)) from public.injury_snapshots i),
    'runs', coalesce((select jsonb_object_agg(r.job, to_jsonb(r)) from public.brief_runs r), '{}')
  );
end;
$$;

revoke all on function public.brief_ingest_state(text, timestamptz) from public;
grant execute on function public.brief_ingest_state(text, timestamptz) to anon, authenticated;
