-- Commentators: the takes in new podcast episodes (First Take, The Hoop Collective, the shows with `takes` in
-- src/features/brief/sources.ts), digested by Gemini from the audio. An hourly GitHub Actions job
-- (.github/workflows/takes.yml, scripts/digest-takes.ts) picks the episodes the media job stored in media_episodes,
-- has the model listen, checks each quote against the audio and writes one row per episode with the brief's token
-- (private.brief_writers, migration 0015). Read by signed-in, allowlisted people only. No transcript is stored:
-- only a few short takes per episode, each with its time in the episode.

create table public.episode_takes (
  episode_id text primary key references public.media_episodes (id) on delete cascade,
  source text not null check (source ~ '^[a-z0-9-]{2,40}$'),
  -- done: digested (no takes when the episode had nothing on the NBA); failed: the last try failed.
  status text not null check (status in ('done', 'failed')),
  -- The takes as src/features/brief/takes/schema.ts writes them: speaker, players, teams, the summary in Chinese
  -- and English, an optional short quote and the second it starts at.
  takes jsonb not null default '[]' check (jsonb_typeof(takes) = 'array' and jsonb_array_length(takes) <= 8),
  -- Every take's ESPN player and team ids, for the player and team pages.
  players text[] not null default '{}',
  teams text[] not null default '{}',
  -- The model that wrote it and when, shown with every digest (it is AI-generated).
  model text check (length(model) <= 100),
  generated_at timestamptz,
  -- How many tries failed, the last error, and when the job may try again.
  attempts smallint not null default 0,
  error text check (length(error) <= 1000),
  retry_at timestamptz,
  updated_at timestamptz not null default now(),
  check (octet_length(takes::text) <= 30000)
);

create index episode_takes_generated on public.episode_takes (generated_at desc) where status = 'done';
create index episode_takes_players on public.episode_takes using gin (players);
create index episode_takes_teams on public.episode_takes using gin (teams);

alter table public.episode_takes enable row level security;
create policy "allowed people can read" on public.episode_takes for select to authenticated
  using ((select public.is_email_allowed(auth.jwt() ->> 'email')));
grant select on public.episode_takes to authenticated;
grant all on public.episode_takes to service_role;

-- The episodes of `sources` published since `since` that have no digest yet, or whose last try failed and may be
-- tried again (fewer than `max_attempts` failures, past retry_at); newest first, at most `max_count`. And how many
-- digests were written since `count_since`, for the job's daily cap.
create or replace function public.takes_queue(
  token text,
  sources text[],
  since timestamptz,
  max_count integer,
  max_attempts integer,
  count_since timestamptz
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.check_brief_writer(token);
  return jsonb_build_object(
    'episodes', coalesce((
      select jsonb_agg(to_jsonb(q) order by q.published_at desc)
      from (
        select m.id, m.source, m.title, m.url, m.published_at, m.duration_seconds, coalesce(t.attempts, 0) as attempts
        from public.media_episodes m
        left join public.episode_takes t on t.episode_id = m.id
        where m.source = any (takes_queue.sources)
          and m.kind = 'podcast'
          and m.published_at >= takes_queue.since
          and (t.episode_id is null
               or (t.status = 'failed' and t.attempts < takes_queue.max_attempts
                   and (t.retry_at is null or t.retry_at <= now())))
        order by m.published_at desc
        limit greatest(0, least(takes_queue.max_count, 50))
      ) q
    ), '[]'),
    'written', (select count(*) from public.episode_takes t
                where t.status = 'done' and t.generated_at >= takes_queue.count_since)
  );
end;
$$;

-- Stores an episode's digest (replacing a failed try).
create or replace function public.save_episode_takes(
  token text,
  episode_id text,
  takes jsonb,
  players text[],
  teams text[],
  model text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_brief_writer(token);
  if jsonb_typeof(takes) <> 'array' then
    raise exception 'takes must be an array' using errcode = '22023';
  end if;
  insert into public.episode_takes as t (episode_id, source, status, takes, players, teams, model, generated_at,
                                         attempts, error, retry_at)
  select m.id, m.source, 'done', save_episode_takes.takes, coalesce(save_episode_takes.players, '{}'),
         coalesce(save_episode_takes.teams, '{}'), save_episode_takes.model, now(), 0, null, null
  from public.media_episodes m where m.id = save_episode_takes.episode_id
  on conflict on constraint episode_takes_pkey do update
    set status = 'done', takes = excluded.takes, players = excluded.players, teams = excluded.teams,
        model = excluded.model, generated_at = now(), error = null, retry_at = null, updated_at = now();
end;
$$;

-- Records a failed try: the job tries again after `retry_at`, until it has failed `max_attempts` times (see
-- takes_queue). A digest already written stays.
create or replace function public.episode_takes_failed(token text, episode_id text, error text, retry_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_brief_writer(token);
  insert into public.episode_takes as t (episode_id, source, status, attempts, error, retry_at)
  select m.id, m.source, 'failed', 1, left(coalesce(episode_takes_failed.error, 'failed'), 1000),
         episode_takes_failed.retry_at
  from public.media_episodes m where m.id = episode_takes_failed.episode_id
  on conflict on constraint episode_takes_pkey do update
    set attempts = t.attempts + 1, error = excluded.error, retry_at = excluded.retry_at, updated_at = now()
    where t.status = 'failed';
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'takes_queue(text, text[], timestamptz, integer, integer, timestamptz)',
    'save_episode_takes(text, text, jsonb, text[], text[], text)',
    'episode_takes_failed(text, text, text, timestamptz)'
  ] loop
    execute format('revoke all on function public.%s from public', f);
    -- The token is the check; the job calls these with the app's publishable key.
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;

-- The digests the reader may see (security invoker: the policy above applies), newest episode first, with their
-- episode's show, title, link and time: written since `since`, about `player` or `team` when given, at most
-- `max_count`.
create or replace function public.takes_view(since timestamptz, player text, team text, max_count integer)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_agg(x.row order by x.published_at desc), '[]')
  from (
    select m.published_at,
           jsonb_build_object(
             'episode_id', t.episode_id, 'source', t.source, 'takes', t.takes, 'players', t.players,
             'teams', t.teams, 'model', t.model, 'generated_at', t.generated_at, 'title', m.title, 'url', m.url,
             'published_at', m.published_at, 'duration_seconds', m.duration_seconds
           ) as row
    from public.episode_takes t
    join public.media_episodes m on m.id = t.episode_id
    where t.status = 'done'
      and jsonb_array_length(t.takes) > 0
      and m.published_at >= takes_view.since
      and (takes_view.player is null or takes_view.player = any (t.players))
      and (takes_view.team is null or takes_view.team = any (t.teams))
    order by m.published_at desc
    limit greatest(0, least(takes_view.max_count, 100))
  ) x;
$$;

revoke all on function public.takes_view(timestamptz, text, text, integer) from public;
grant execute on function public.takes_view(timestamptz, text, text, integer) to authenticated;
