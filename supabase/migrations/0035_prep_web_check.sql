-- The prep's web check (src/features/prep/verify): after a prep is written, a second model checks its facts,
-- first against the site's data, then with Grounding with Google Search, and the page marks each claim as
-- checked, unchecked or in conflict, with the sources and Google's Search Suggestions (docs/prep.md).
--
-- - pregame_preps.verification: the check's result for that prep, shown only to its owner (the table's policies).
-- - prep_web_checks: every Google Search call the site makes, for the shared daily limit. Gemini's free tier
--   counts grounded requests per Google Cloud project, so the limit is for the whole site, not per person.
--   No policies: clients can't read or change it; only the functions below (and admin tasks) can.
-- Written to run twice. See docs/operations.md, Migrations.

alter table public.pregame_preps
  add column if not exists verification jsonb check (pg_column_size(verification) <= 262144);
grant update (verification) on public.pregame_preps to authenticated;

create table if not exists public.prep_web_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The prep it checked; kept (as null) when the prep is deleted, so the call still counts.
  prep_id uuid references public.pregame_preps (id) on delete set null,
  model text not null check (length(model) <= 100),
  -- The Gemini API's day: its daily limits reset at midnight Pacific time.
  day date not null default (now() at time zone 'America/Los_Angeles')::date,
  -- How the call ended: still running, answered, failed, or turned away for quota.
  outcome text not null default 'started' check (outcome in ('started', 'done', 'failed', 'quota')),
  started_at timestamptz not null default now()
);

create index if not exists prep_web_checks_day on public.prep_web_checks (day, started_at desc);
create index if not exists prep_web_checks_user on public.prep_web_checks (user_id, started_at desc);

alter table public.prep_web_checks enable row level security;
revoke all on public.prep_web_checks from anon, authenticated;
grant select, insert, update, delete on public.prep_web_checks to service_role;

-- The limit. src/features/prep/quota.ts shows the same number (a unit test keeps them equal).
-- 20 Google Search calls a day for the whole site: the free tier's daily requests for Gemini Live 1.

-- How many web checks the site has left today, and when more come (the next midnight Pacific time) when none
-- are left. After Google turned this person's last check away for quota, none for them for 10 minutes, so a
-- used-up free tier isn't asked again on every prep.
create or replace function public.prep_web_check_quota()
returns table (day_left integer, retry_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'America/Los_Angeles')::date;
  used integer;
  refused timestamptz;
begin
  if uid is null or not public.is_email_allowed(auth.jwt() ->> 'email') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select count(*) into used from public.prep_web_checks c where c.day = today;
  day_left := greatest(0, 20 - used);
  retry_at := null;
  if day_left = 0 then
    retry_at := ((today + 1)::timestamp at time zone 'America/Los_Angeles');
  else
    select c.started_at into refused from public.prep_web_checks c
      where c.user_id = uid and c.day = today and c.outcome = 'quota'
        and c.started_at > now() - interval '10 minutes'
      order by c.started_at desc limit 1;
    if refused is not null then
      retry_at := refused + interval '10 minutes';
    end if;
  end if;
  return next;
end;
$$;

-- (Dropped first: a function's result columns can't change with create or replace.)
drop function if exists public.start_prep_web_check(uuid, text);

-- Takes one of the day's web checks for one of her preps, under a site-wide lock, so two requests at once can't
-- both take the last one. Returns the call's id, or no id, how many are left today and when to try again.
create or replace function public.start_prep_web_check(prep uuid, model_id text)
returns table (check_id uuid, day_left integer, retry_at timestamptz)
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
  if not exists (select 1 from public.pregame_preps p where p.id = prep and p.user_id = uid) then
    raise exception 'Not her prep' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('prep_web_check', 0));
  select * into quota from public.prep_web_check_quota();
  day_left := quota.day_left;
  retry_at := quota.retry_at;
  if quota.day_left = 0 or quota.retry_at is not null then
    check_id := null;
    return next;
    return;
  end if;
  insert into public.prep_web_checks (user_id, prep_id, model) values (uid, prep, model_id)
    returning id into check_id;
  day_left := quota.day_left - 1;
  return next;
end;
$$;

-- Records how her call ended. A call Google turned away still counts: the free tier counted it too.
create or replace function public.finish_prep_web_check(check_id uuid, result text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  changed integer;
begin
  if uid is null or not public.is_email_allowed(auth.jwt() ->> 'email') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if result not in ('done', 'failed', 'quota') then
    raise exception 'Unknown result' using errcode = '22023';
  end if;
  update public.prep_web_checks c set outcome = result
    where c.id = check_id and c.user_id = uid and c.outcome = 'started';
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

revoke all on function public.prep_web_check_quota() from public;
revoke all on function public.start_prep_web_check(uuid, text) from public;
revoke all on function public.finish_prep_web_check(uuid, text) from public;
grant execute on function public.prep_web_check_quota() to authenticated;
grant execute on function public.start_prep_web_check(uuid, text) to authenticated;
grant execute on function public.finish_prep_web_check(uuid, text) to authenticated;

-- Schema version: keep this last (docs/operations.md, Migrations). The Release workflow deploys no code that needs
-- this file until production has run it.
insert into public.applied_migrations (version) values (35) on conflict (version) do nothing;
