-- Pregame broadcast prep: the research brief, monologue and interview questions a model (Gemini or Claude)
-- writes for a game. Each person sees only their own preps. A generation uses a shared quota or costs money,
-- so starting one goes through public.start_pregame_prep, which also enforces a per-person rate limit no
-- client can get around.

create table public.pregame_preps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- ESPN event id.
  game_id text not null check (game_id ~ '^[0-9]{1,20}$'),
  -- The form as submitted (src/features/prep/inputs.ts).
  inputs jsonb not null check (pg_column_size(inputs) <= 16384),
  status text not null default 'running' check (status in ('running', 'done', 'partial', 'failed')),
  -- The Markdown written so far; saved as it streams, so an interrupted run keeps what it had.
  content text not null default '' check (length(content) <= 200000),
  -- Pages the model cited or read: [{ url, title }].
  sources jsonb not null default '[]',
  -- Every address the research turned up, so links in the text can be checked against them.
  known_urls jsonb not null default '[]',
  -- The web searches it ran, in order.
  searches jsonb not null default '[]',
  -- Why a run ended early (a failure code, see src/features/prep/events.ts).
  error text check (length(error) <= 200),
  -- Who wrote it (src/features/prep/provider.ts), with the model's own name for itself once it answers.
  provider text check (provider in ('gemini', 'claude')),
  model text check (length(model) <= 100),
  -- Whether it could search the web (Gemini's free tier can't), so the page can say what it is based on.
  web_search boolean,
  usage jsonb,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index pregame_preps_user_game on public.pregame_preps (user_id, game_id, created_at desc);

alter table public.pregame_preps enable row level security;

create policy "allowed owner can read" on public.pregame_preps for select to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
create policy "allowed owner can update" on public.pregame_preps for update to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')))
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
create policy "allowed owner can delete" on public.pregame_preps for delete to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));

-- No direct inserts (start_pregame_prep makes rows), and updates only to what a run writes.
revoke all on public.pregame_preps from anon, authenticated;
grant select, delete on public.pregame_preps to authenticated;
grant update (status, content, sources, known_urls, searches, error, model, web_search, usage, finished_at)
  on public.pregame_preps to authenticated;
grant select, insert, update, delete on public.pregame_preps to service_role;

-- When each person started a generation. Separate from the preps, so deleting a prep doesn't give a run
-- back. No policies: clients can't read or change it; only the functions below (and admin tasks) can.
create table public.pregame_prep_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The prep it started; kept (as null) when the prep is deleted, so the run still counts.
  prep_id uuid references public.pregame_preps (id) on delete set null,
  started_at timestamptz not null default now()
);
create index pregame_prep_runs_user on public.pregame_prep_runs (user_id, started_at desc);
alter table public.pregame_prep_runs enable row level security;
revoke all on public.pregame_prep_runs from anon, authenticated;
grant select, insert, delete on public.pregame_prep_runs to service_role;

-- The limits. src/features/prep/quota.ts shows the same numbers (a unit test keeps them equal).
-- 5 generations an hour and 20 a day.

-- How many runs the signed-in person has left, and when the next one frees up when none are left.
create or replace function public.pregame_prep_quota()
returns table (hour_left integer, day_left integer, retry_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  hour_used integer;
  day_used integer;
begin
  if uid is null or not public.is_email_allowed(auth.jwt() ->> 'email') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select count(*) filter (where r.started_at > now() - interval '1 hour'), count(*)
    into hour_used, day_used
    from public.pregame_prep_runs r
    where r.user_id = uid and r.started_at > now() - interval '1 day';
  hour_left := greatest(0, 5 - hour_used);
  day_left := greatest(0, 20 - day_used);
  retry_at := null;
  -- With none left, a run frees up when enough of the oldest leave the window to bring the count under the
  -- limit: with exactly the limit used, that is the oldest one.
  if day_left = 0 then
    select r.started_at + interval '1 day' into retry_at from public.pregame_prep_runs r
      where r.user_id = uid and r.started_at > now() - interval '1 day'
      order by r.started_at offset day_used - 20 limit 1;
  elsif hour_left = 0 then
    select r.started_at + interval '1 hour' into retry_at from public.pregame_prep_runs r
      where r.user_id = uid and r.started_at > now() - interval '1 hour'
      order by r.started_at offset hour_used - 5 limit 1;
  end if;
  return next;
end;
$$;

-- Starts a prep if the person has runs left: records the run and makes the row, in one transaction under a
-- per-person lock, so two requests at once can't both take the last run. Returns the new prep's id, or no
-- id and when to try again.
create or replace function public.start_pregame_prep(game text, form jsonb, provider_id text, model_id text)
returns table (prep_id uuid, retry_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  quota record;
begin
  if uid is null or not public.is_email_allowed(auth.jwt() ->> 'email') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pregame_prep:' || uid::text, 0));
  select * into quota from public.pregame_prep_quota();
  if quota.hour_left = 0 or quota.day_left = 0 then
    prep_id := null;
    retry_at := quota.retry_at;
    return next;
    return;
  end if;
  insert into public.pregame_preps (user_id, game_id, inputs, provider, model)
    values (uid, game, form, provider_id, model_id)
    returning id into prep_id;
  insert into public.pregame_prep_runs (user_id, prep_id) values (uid, prep_id);
  retry_at := null;
  return next;
end;
$$;

-- Gives a run back when the model provider turned it away before writing anything (Gemini's free quota is
-- shared by the whole site, so running out of it isn't her doing). Only for her own run, in its first two
-- minutes, while its prep is still empty: a run that wrote something always counts.
create or replace function public.refund_pregame_prep_run(prep uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  removed integer;
begin
  if uid is null or not public.is_email_allowed(auth.jwt() ->> 'email') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  delete from public.pregame_prep_runs r
    using public.pregame_preps p
    where r.prep_id = prep and p.id = prep and r.user_id = uid and p.user_id = uid
      and r.started_at > now() - interval '2 minutes' and p.content = '';
  get diagnostics removed = row_count;
  return removed > 0;
end;
$$;

revoke all on function public.pregame_prep_quota() from public;
revoke all on function public.start_pregame_prep(text, jsonb, text, text) from public;
revoke all on function public.refund_pregame_prep_run(uuid) from public;
grant execute on function public.pregame_prep_quota() to authenticated;
grant execute on function public.start_pregame_prep(text, jsonb, text, text) to authenticated;
grant execute on function public.refund_pregame_prep_run(uuid) to authenticated;
