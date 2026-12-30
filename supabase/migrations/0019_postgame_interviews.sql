-- Post-game interview support (src/features/postgame): per game, the players she shortlists for PR, the one PR
-- assigns, her sideline notes, the question sets a model (Gemini) writes at the game's checkpoints, and the Chinese
-- translations of the players' answers. Plus her interview style, edited in Profile. Everything is hers alone,
-- read and written only while her email is allowlisted, like the other personal tables.
--
-- A generation uses the shared free quota, so starting one goes through public.start_postgame_run, which also
-- enforces a per-person limit no client can get around, and claims each checkpoint once.

-- One per person and game: where the interview stands.
create table public.postgame_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- ESPN event id.
  game_id text not null check (game_id ~ '^[0-9]{1,20}$'),
  -- shortlisting: picking players; awaiting_pr: the list is with PR; confirmed: PR assigned a player;
  -- fallback: no word from PR in time, so the team questions; done: the interview is over.
  phase text not null default 'shortlisting'
    check (phase in ('shortlisting', 'awaiting_pr', 'confirmed', 'fallback', 'done')),
  -- dual: the game is close late, so both teams are prepared until the winner is known.
  mode text not null default 'single' check (mode in ('single', 'dual')),
  confirmed_player_id text check (confirmed_player_id ~ '^[0-9]{1,20}$'),
  confirmed_team_id text check (confirmed_team_id ~ '^[0-9]{1,4}$'),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, game_id),
  -- For the children's foreign keys, so a row can only hang off one of her own sessions.
  unique (id, user_id),
  check ((confirmed_player_id is null) = (confirmed_team_id is null))
);

alter table public.postgame_sessions enable row level security;
create policy "allowed owner can do everything" on public.postgame_sessions for all to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')))
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
revoke all on public.postgame_sessions from anon, authenticated;
grant select, insert, delete on public.postgame_sessions to authenticated;
grant update (phase, mode, confirmed_player_id, confirmed_team_id, confirmed_at, updated_at)
  on public.postgame_sessions to authenticated;
grant all on public.postgame_sessions to service_role;

-- The players she submits to PR: at most 3 per team, held by the database. Each takes one of the team's three
-- slots, and a slot can hold one player, so a fourth has nowhere to go (even from two requests at once).
create table public.postgame_shortlist (
  session_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  team_id text not null check (team_id ~ '^[0-9]{1,4}$'),
  player_id text not null check (player_id ~ '^[0-9]{1,20}$'),
  slot smallint not null check (slot between 1 and 3),
  created_at timestamptz not null default now(),
  primary key (session_id, player_id),
  unique (session_id, team_id, slot),
  foreign key (session_id, user_id) references public.postgame_sessions (id, user_id) on delete cascade
);

alter table public.postgame_shortlist enable row level security;
create policy "allowed owner can do everything" on public.postgame_shortlist for all to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')))
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
revoke all on public.postgame_shortlist from anon, authenticated;
grant select, insert, delete on public.postgame_shortlist to authenticated;
grant all on public.postgame_shortlist to service_role;

-- Her sideline observations, append-only: each is stamped with the game's period, clock and score at the
-- moment she typed it (as the app read them then), so the model knows when it happened.
create table public.postgame_notes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 500),
  -- Unset before tip-off.
  period smallint check (period between 1 and 20),
  -- Time left in the period as ESPN shows it: "5:21", "45.2".
  clock text check (clock ~ '^[0-9]{1,2}(:[0-9]{2}|\.[0-9])?$'),
  home_score smallint check (home_score between 0 and 400),
  away_score smallint check (away_score between 0 and 400),
  -- pre, in or post, as the game stood.
  game_state text not null default 'in' check (game_state in ('pre', 'in', 'post')),
  created_at timestamptz not null default now(),
  foreign key (session_id, user_id) references public.postgame_sessions (id, user_id) on delete cascade
);
create index postgame_notes_session on public.postgame_notes (session_id, created_at);

alter table public.postgame_notes enable row level security;
create policy "allowed owner can read" on public.postgame_notes for select to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
create policy "allowed owner can add" on public.postgame_notes for insert to authenticated
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
-- No updates or deletes: the record of what she saw stays as she typed it.
revoke all on public.postgame_notes from anon, authenticated;
grant select, insert on public.postgame_notes to authenticated;
grant all on public.postgame_notes to service_role;

-- Every model run she starts (questions, a transcription, a translation), for her limits and for claiming each
-- checkpoint once. No direct writes: only the functions below change it.
create table public.postgame_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  kind text not null check (kind in ('questions', 'transcribe', 'translate')),
  -- For questions: a checkpoint the game reached, her "Generate now", or PR's confirmed player.
  trigger text check (trigger in ('checkpoint', 'manual', 'confirm')),
  checkpoint text check (checkpoint ~ '^(q3_end|q4_5min|q4_3min|ot_[0-9]{1,2}_(2min|end)|final|manual)$'),
  team_id text check (team_id ~ '^[0-9]{1,4}$'),
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  error text check (length(error) <= 200),
  model text check (length(model) <= 100),
  latency_ms integer check (latency_ms >= 0),
  -- Given back: the provider turned it away (the shared free quota ran out), so it doesn't count.
  refunded boolean not null default false,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (id, user_id),
  check ((kind = 'questions') = (trigger is not null and checkpoint is not null and team_id is not null)),
  foreign key (session_id, user_id) references public.postgame_sessions (id, user_id) on delete cascade
);
create index postgame_runs_user on public.postgame_runs (user_id, kind, started_at desc);
create index postgame_runs_session on public.postgame_runs (session_id, started_at desc);
-- A checkpoint is written once per team, whoever's poll noticed it first.
create unique index postgame_runs_checkpoint on public.postgame_runs (session_id, checkpoint, team_id)
  where kind = 'questions' and trigger = 'checkpoint';

alter table public.postgame_runs enable row level security;
create policy "allowed owner can read" on public.postgame_runs for select to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
revoke all on public.postgame_runs from anon, authenticated;
grant select on public.postgame_runs to authenticated;
grant all on public.postgame_runs to service_role;

-- Every question set ever written, never replaced: one per player or team fallback per run.
create table public.postgame_question_sets (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null,
  session_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- player: for one shortlisted player; team: the fallback about the team and its standouts.
  scenario text not null check (scenario in ('player', 'team')),
  team_id text not null check (team_id ~ '^[0-9]{1,4}$'),
  player_id text check (player_id ~ '^[0-9]{1,20}$'),
  checkpoint text not null check (checkpoint ~ '^(q3_end|q4_5min|q4_3min|ot_[0-9]{1,2}_(2min|end)|final|manual)$'),
  -- The game as the model saw it: score, period, clock, the latest run.
  snapshot jsonb not null default '{}' check (pg_column_size(snapshot) <= 16384),
  -- [{ question, intent }], 5 or 6 of them (src/features/postgame/schema.ts).
  questions jsonb not null
    check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 8
           and pg_column_size(questions) <= 16384),
  model text check (length(model) <= 100),
  created_at timestamptz not null default now(),
  check ((scenario = 'player') = (player_id is not null)),
  foreign key (session_id, user_id) references public.postgame_sessions (id, user_id) on delete cascade,
  foreign key (run_id, user_id) references public.postgame_runs (id, user_id) on delete cascade
);
create index postgame_question_sets_session on public.postgame_question_sets (session_id, created_at desc);

alter table public.postgame_question_sets enable row level security;
create policy "allowed owner can read" on public.postgame_question_sets for select to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
create policy "allowed owner can add" on public.postgame_question_sets for insert to authenticated
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
revoke all on public.postgame_question_sets from anon, authenticated;
grant select, insert on public.postgame_question_sets to authenticated;
grant all on public.postgame_question_sets to service_role;

-- A player's answer and its Chinese translation, paragraph by paragraph.
create table public.postgame_translations (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  player_id text check (player_id ~ '^[0-9]{1,20}$'),
  -- pasted, or recorded (then transcribed by transcribe_model, and maybe edited before translating).
  input text not null check (input in ('paste', 'audio')),
  source text not null check (length(source) between 1 and 20000),
  zh text not null check (length(zh) <= 40000),
  -- [{ en, zh }], one per paragraph, in order.
  paragraphs jsonb not null check (jsonb_typeof(paragraphs) = 'array' and pg_column_size(paragraphs) <= 65536),
  model text check (length(model) <= 100),
  transcribe_model text check (length(transcribe_model) <= 100),
  created_at timestamptz not null default now(),
  foreign key (session_id, user_id) references public.postgame_sessions (id, user_id) on delete cascade
);
create index postgame_translations_session on public.postgame_translations (session_id, created_at desc);

alter table public.postgame_translations enable row level security;
create policy "allowed owner can do everything" on public.postgame_translations for all to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')))
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
revoke all on public.postgame_translations from anon, authenticated;
grant select, insert, delete on public.postgame_translations to authenticated;
grant all on public.postgame_translations to service_role;

-- How she interviews: a description and her own examples, put into every post-game prompt in a fixed slot. Her
-- examples live here only, never in the (public) repository.
create table public.interview_styles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  description text not null default '' check (length(description) <= 2000),
  -- [{ context, question, answer? }] (src/features/postgame/inputs.ts).
  examples jsonb not null default '[]'
    check (jsonb_typeof(examples) = 'array' and jsonb_array_length(examples) <= 20
           and pg_column_size(examples) <= 32768),
  updated_at timestamptz not null default now()
);

alter table public.interview_styles enable row level security;
create policy "allowed owner can do everything" on public.interview_styles for all to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')))
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
revoke all on public.interview_styles from anon, authenticated;
grant select, insert, update, delete on public.interview_styles to authenticated;
grant all on public.interview_styles to service_role;

-- The limits. src/features/postgame/quota.ts shows the same numbers (a unit test keeps them equal).
-- Questions: 30 an hour and 80 a day (a close game takes about 7, each overtime about 4 more). Transcriptions and
-- translations: 20 an hour and 60 a day each.
create or replace function public.postgame_limits(run_kind text, out per_hour integer, out per_day integer)
language sql
immutable
set search_path = ''
as $$
  select case run_kind when 'questions' then 30 else 20 end,
         case run_kind when 'questions' then 80 else 60 end;
$$;

-- How many runs of a kind the signed-in person has left, and when the next one frees up when none are left.
create or replace function public.postgame_quota(run_kind text)
returns table (hour_left integer, day_left integer, retry_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  lim record;
  hour_used integer;
  day_used integer;
begin
  if uid is null or not public.is_email_allowed(auth.jwt() ->> 'email') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if run_kind not in ('questions', 'transcribe', 'translate') then
    raise exception 'Unknown run kind' using errcode = '22023';
  end if;
  select * into lim from public.postgame_limits(run_kind);
  select count(*) filter (where r.started_at > now() - interval '1 hour'), count(*)
    into hour_used, day_used
    from public.postgame_runs r
    where r.user_id = uid and r.kind = run_kind and not r.refunded and r.started_at > now() - interval '1 day';
  hour_left := greatest(0, lim.per_hour - hour_used);
  day_left := greatest(0, lim.per_day - day_used);
  retry_at := null;
  if day_left = 0 then
    select r.started_at + interval '1 day' into retry_at from public.postgame_runs r
      where r.user_id = uid and r.kind = run_kind and not r.refunded and r.started_at > now() - interval '1 day'
      order by r.started_at offset day_used - lim.per_day limit 1;
  elsif hour_left = 0 then
    select r.started_at + interval '1 hour' into retry_at from public.postgame_runs r
      where r.user_id = uid and r.kind = run_kind and not r.refunded and r.started_at > now() - interval '1 hour'
      order by r.started_at offset hour_used - lim.per_hour limit 1;
  end if;
  return next;
end;
$$;

-- Starts a run if she has runs left: in one transaction under a per-person lock, so two requests at once can't
-- both take the last run, or both claim the same checkpoint. Returns the run's id; or, for a checkpoint that
-- already has a run, that run's id with `existing` (nothing taken); or no id and when to try again.
create or replace function public.start_postgame_run(
  session uuid,
  run_kind text,
  run_trigger text,
  run_checkpoint text,
  team text,
  model_id text
)
returns table (run_id uuid, existing boolean, retry_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  quota record;
  found uuid;
begin
  if uid is null or not public.is_email_allowed(auth.jwt() ->> 'email') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.postgame_sessions s where s.id = session and s.user_id = uid) then
    raise exception 'No such session' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('postgame_run:' || uid::text, 0));
  if run_kind = 'questions' and run_trigger = 'checkpoint' then
    select r.id into found from public.postgame_runs r
      where r.session_id = session and r.kind = 'questions' and r.trigger = 'checkpoint'
        and r.checkpoint = run_checkpoint and r.team_id = team;
    if found is not null then
      run_id := found;
      existing := true;
      retry_at := null;
      return next;
      return;
    end if;
  end if;
  select * into quota from public.postgame_quota(run_kind);
  if quota.hour_left = 0 or quota.day_left = 0 then
    run_id := null;
    existing := false;
    retry_at := quota.retry_at;
    return next;
    return;
  end if;
  insert into public.postgame_runs (user_id, session_id, kind, trigger, checkpoint, team_id, model)
    values (uid, session, run_kind, run_trigger, run_checkpoint, team, model_id)
    returning id into run_id;
  existing := false;
  retry_at := null;
  return next;
end;
$$;

-- Records how her run ended.
create or replace function public.finish_postgame_run(
  run uuid,
  run_status text,
  run_error text,
  model_id text,
  latency integer
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not public.is_email_allowed(auth.jwt() ->> 'email') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if run_status not in ('done', 'failed') then
    raise exception 'A run ends done or failed' using errcode = '22023';
  end if;
  update public.postgame_runs r
    set status = run_status, error = left(run_error, 200), model = coalesce(left(model_id, 100), r.model),
        latency_ms = greatest(0, latency), finished_at = now()
    where r.id = run and r.user_id = uid and r.status = 'running';
end;
$$;

-- Gives a run back when the model provider turned it away before writing anything (Gemini's free quota is shared
-- by the whole site, so running out of it isn't her doing). Only for her own run, in its first two minutes,
-- with no question sets. The run is kept (failed), so its checkpoint isn't claimed again on every poll; her
-- "Generate now" can still try.
create or replace function public.refund_postgame_run(run uuid)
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
  update public.postgame_runs r set refunded = true
    where r.id = run and r.user_id = uid and not r.refunded
      and r.started_at > now() - interval '2 minutes'
      and not exists (select 1 from public.postgame_question_sets q where q.run_id = r.id);
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

revoke all on function public.postgame_limits(text) from public;
revoke all on function public.postgame_quota(text) from public;
revoke all on function public.start_postgame_run(uuid, text, text, text, text, text) from public;
revoke all on function public.finish_postgame_run(uuid, text, text, text, integer) from public;
revoke all on function public.refund_postgame_run(uuid) from public;
grant execute on function public.postgame_limits(text) to authenticated;
grant execute on function public.postgame_quota(text) to authenticated;
grant execute on function public.start_postgame_run(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.finish_postgame_run(uuid, text, text, text, integer) to authenticated;
grant execute on function public.refund_postgame_run(uuid) to authenticated;
