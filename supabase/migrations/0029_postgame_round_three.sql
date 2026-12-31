-- Post-game interviews, round 3 (src/features/postgame, docs/postgame.md), on top of 0019 and 0021. Written to run
-- on a database that already has their rows: it only adds.
--
-- - Sending her players to PR is a step of its own: when she sent them, and whom, so the page can say it waits
--   for PR's answer, and that the list changed since.
-- - The second key moment of the fourth is 2 minutes left, not 3 (q4_2min); q4_3min stays allowed for the runs
--   and sets written before.
-- - The questions she picks to ask are kept on their own, with the moment and score they were written at, so a
--   pick outlives the set it came from (only the 2 newest sets of each are kept, 0021).

-- Sessions: sent to PR, and the players sent.
alter table public.postgame_sessions
  add column pr_sent_at timestamptz,
  add column pr_sent_players text[]
    check (cardinality(pr_sent_players) <= 6 and array_to_string(pr_sent_players, ',') ~ '^[0-9]{1,20}(,[0-9]{1,20})*$'),
  add constraint postgame_sessions_pr_sent_check check ((pr_sent_at is null) = (pr_sent_players is null));
grant update (pr_sent_at, pr_sent_players) on public.postgame_sessions to authenticated;

-- Key moments: 2 minutes left in the fourth.
alter table public.postgame_runs
  drop constraint postgame_runs_checkpoint_check,
  add constraint postgame_runs_checkpoint_check
    check (checkpoint ~ '^(q3_end|q4_5min|q4_[23]min|ot_[0-9]{1,2}_(2min|end)|final|manual)$');
alter table public.postgame_question_sets
  drop constraint postgame_question_sets_checkpoint_check,
  add constraint postgame_question_sets_checkpoint_check
    check (checkpoint ~ '^(q3_end|q4_5min|q4_[23]min|ot_[0-9]{1,2}_(2min|end)|final|manual)$');

-- The questions she picked, copied from their set (which may be deleted later), for her interview summary.
create table public.postgame_picked_questions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The set and the question's place in it, when picked. No foreign key: the pick stays when the set goes.
  set_id uuid not null,
  question_index smallint not null check (question_index between 0 and 7),
  scenario text not null check (scenario in ('player', 'team')),
  team_id text not null check (team_id ~ '^[0-9]{1,4}$'),
  player_id text check (player_id ~ '^[0-9]{1,20}$'),
  question text not null check (length(question) between 1 and 1000),
  intent text not null default '' check (length(intent) <= 1000),
  checkpoint text not null check (checkpoint ~ '^(q3_end|q4_5min|q4_[23]min|ot_[0-9]{1,2}_(2min|end)|final|manual)$'),
  -- The game as the set was written: score, period, clock.
  snapshot jsonb not null default '{}' check (pg_column_size(snapshot) <= 16384),
  picked_at timestamptz not null default now(),
  unique (session_id, set_id, question_index),
  check ((scenario = 'player') = (player_id is not null)),
  foreign key (session_id, user_id) references public.postgame_sessions (id, user_id) on delete cascade
);
create index postgame_picked_questions_session on public.postgame_picked_questions (session_id, picked_at);

alter table public.postgame_picked_questions enable row level security;
create policy "allowed owner can do everything" on public.postgame_picked_questions for all to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')))
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
revoke all on public.postgame_picked_questions from anon, authenticated;
grant select, insert, delete on public.postgame_picked_questions to authenticated;
grant all on public.postgame_picked_questions to service_role;
