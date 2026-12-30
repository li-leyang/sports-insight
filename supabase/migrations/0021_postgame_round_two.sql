-- Post-game interviews, round 2 (src/features/postgame, docs/postgame.md), on top of 0019_postgame_interviews.sql.
-- Written to run on a database that already has 0019's rows: every change keeps or moves what is there.
--
-- - An interview is no longer a sequence of phases. She picks the team she interviews (and can change it until the
--   end), PR's pick can change too, and the interview is done when she says so or by itself 2 hours after ESPN's
--   final, through the site's schedule (the functions at the end).
-- - One questions run writes for both teams at once, so a run no longer has a team, and a key moment is claimed
--   once per game, not once per team.
-- - Only the 2 newest question sets of each player and of each team are kept.
-- - An answer the model provider turned away is kept as a pending translation, to translate later in one tap.

-- Sessions: the interview team, ESPN's end time, and done (who and when) in place of the phase.
alter table public.postgame_sessions
  -- The team she interviews, which she can change until the final; unset, the team ahead (the winner once over).
  add column interview_team_id text check (interview_team_id ~ '^[0-9]{1,4}$'),
  -- When ESPN says the game ended (its "End Game" play), once known.
  add column ended_at timestamptz,
  -- The interview is over: she finished it (user), or 2 hours passed after the final (auto). Then it is archived.
  add column done_at timestamptz,
  add column done_by text check (done_by in ('user', 'auto')),
  add constraint postgame_sessions_done_check check ((done_at is null) = (done_by is null));

-- A finished interview stays finished; the team PR confirmed is the team she interviews.
update public.postgame_sessions
  set done_at = updated_at, done_by = 'user'
  where phase = 'done';
update public.postgame_sessions
  set interview_team_id = confirmed_team_id
  where confirmed_team_id is not null;

alter table public.postgame_sessions drop column phase;
create index postgame_sessions_open on public.postgame_sessions (game_id) where done_at is null;

revoke update on public.postgame_sessions from authenticated;
grant update (mode, interview_team_id, confirmed_player_id, confirmed_team_id, confirmed_at, ended_at, done_at,
  done_by, updated_at) on public.postgame_sessions to authenticated;

-- Runs: no team, her "Generate" (manual) or a key moment (checkpoint) only.
alter table public.postgame_runs
  drop constraint postgame_runs_check,
  drop constraint postgame_runs_trigger_check;
drop index public.postgame_runs_checkpoint;

-- A run for PR's pick was her doing, like "Generate".
update public.postgame_runs set trigger = 'manual' where trigger = 'confirm';
-- A key moment was claimed once per team; keep the first claim of each and count the others as her own runs, so
-- their question sets and her usage stay as they were.
update public.postgame_runs r set trigger = 'manual'
  where r.kind = 'questions' and r.trigger = 'checkpoint'
    and exists (
      select 1 from public.postgame_runs o
        where o.session_id = r.session_id and o.kind = 'questions' and o.trigger = 'checkpoint'
          and o.checkpoint = r.checkpoint and (o.started_at, o.id) < (r.started_at, r.id)
    );

alter table public.postgame_runs drop column team_id;
alter table public.postgame_runs
  -- For questions: her "Generate" (manual), or a key moment the game reached (checkpoint), which only refreshes
  -- the players and teams that already have questions. One run writes for both teams at once.
  add constraint postgame_runs_trigger_check check (trigger in ('checkpoint', 'manual')),
  add constraint postgame_runs_check check ((kind = 'questions') = (trigger is not null and checkpoint is not null));
-- A key moment is written once, whoever's check of the game noticed it first.
create unique index postgame_runs_checkpoint on public.postgame_runs (session_id, checkpoint)
  where kind = 'questions' and trigger = 'checkpoint';

-- Question sets: questions in English and intents in Chinese; the 2 newest of each player and team are kept.
create index postgame_question_sets_scope
  on public.postgame_question_sets (session_id, team_id, scenario, player_id, created_at desc);

-- Keeps the 2 newest sets of each player and of each team's questions (the newest, and the one before to compare);
-- older ones are deleted, not hidden. Runs as the table's owner: she can't delete sets herself.
create or replace function private.prune_postgame_question_sets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.postgame_question_sets q
    where q.session_id = new.session_id and q.team_id = new.team_id and q.scenario = new.scenario
      and q.player_id is not distinct from new.player_id
      and q.id not in (
        select k.id from public.postgame_question_sets k
          where k.session_id = new.session_id and k.team_id = new.team_id and k.scenario = new.scenario
            and k.player_id is not distinct from new.player_id
          order by k.created_at desc, k.id desc
          limit 2
      );
  return null;
end;
$$;
revoke all on function private.prune_postgame_question_sets() from public;

create trigger postgame_question_sets_keep_two after insert on public.postgame_question_sets
  for each row execute function private.prune_postgame_question_sets();

-- The sets already there, down to the 2 newest of each.
delete from public.postgame_question_sets q
  using (
    select id, row_number() over (
      partition by session_id, team_id, scenario, player_id order by created_at desc, id desc
    ) as n
    from public.postgame_question_sets
  ) ranked
  where q.id = ranked.id and ranked.n > 2;

-- Translations: an answer the provider turned away (the shared free quota ran out) is kept as pending, with no
-- Chinese yet, and translated later in one tap.
alter table public.postgame_translations
  add column status text not null default 'done' check (status in ('done', 'pending')),
  alter column zh set default '',
  alter column paragraphs set default '[]';
grant update (status, zh, paragraphs, model, player_id) on public.postgame_translations to authenticated;

-- The limits stay 30 questions runs an hour and 80 a day (a game takes about 5 to 8: her own presses, each
-- writing for both teams at once, plus the key moments' refreshes; each overtime about 2 more).

-- Starting a run, without the team.
drop function public.start_postgame_run(uuid, text, text, text, text, text);

-- Starts a run if she has runs left: in one transaction under a per-person lock, so two requests at once can't
-- both take the last run, or both claim the same key moment. Returns the run's id; or, for a checkpoint that
-- already has a run, that run's id with `existing` (nothing taken); or no id and when to try again.
create or replace function public.start_postgame_run(
  session uuid,
  run_kind text,
  run_trigger text,
  run_checkpoint text,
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
        and r.checkpoint = run_checkpoint;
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
  insert into public.postgame_runs (user_id, session_id, kind, trigger, checkpoint, model)
    values (uid, session, run_kind, run_trigger, run_checkpoint, model_id)
    returning id into run_id;
  existing := false;
  retry_at := null;
  return next;
end;
$$;

revoke all on function public.start_postgame_run(uuid, text, text, text, text) from public;
grant execute on function public.start_postgame_run(uuid, text, text, text, text) to authenticated;

-- The site's schedule finishes interviews by itself 2 hours after a game's final, whether or not anyone has the
-- page open (src/features/postgame/auto-done.ts, a job of /api/tick). It calls these with the brief writer's
-- token, like the push functions (0016): they see only game ids and end times, nothing of anyone's interview.

-- The games that have an interview still open, with the end time already recorded, if any.
create or replace function public.open_postgame_games(token text)
returns table (game_id text, ended_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.check_brief_writer(token);
  return query
    select s.game_id, max(s.ended_at) from public.postgame_sessions s where s.done_at is null group by s.game_id;
end;
$$;

-- Records when ESPN says the game ended, and finishes its open interviews once that is 2 hours ago. Returns how
-- many it finished.
create or replace function public.end_postgame_game(token text, game text, ended timestamptz)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  finished integer;
begin
  perform private.check_brief_writer(token);
  if game is null or game !~ '^[0-9]{1,20}$' or ended is null or ended > now() + interval '10 minutes' then
    raise exception 'A game id and a past end time are needed' using errcode = '22023';
  end if;
  update public.postgame_sessions s set ended_at = ended, updated_at = now()
    where s.game_id = game and s.done_at is null and s.ended_at is distinct from ended;
  update public.postgame_sessions s set done_at = now(), done_by = 'auto', updated_at = now()
    where s.game_id = game and s.done_at is null and ended <= now() - interval '2 hours';
  get diagnostics finished = row_count;
  return finished;
end;
$$;

revoke all on function public.open_postgame_games(text) from public;
revoke all on function public.end_postgame_game(text, text, timestamptz) from public;
grant execute on function public.open_postgame_games(text) to anon, authenticated;
grant execute on function public.end_postgame_game(text, text, timestamptz) to anon, authenticated;
