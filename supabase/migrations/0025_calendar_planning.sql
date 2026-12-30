-- Calendar planning: how long an event lasts, the travel days she moved or dropped, and the clashes she chose
-- to keep (src/features/calendar/conflicts.ts).

-- Local end time as she typed it; null means the event type's usual length (or all day without a start).
alter table public.events add column end_time time;

-- Travel days are worked out from her games (src/features/calendar/stays.ts); these are her changes to them.
create table public.travel_day_moves (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The stay's id: the ESPN id of its first game.
  stay_id text not null check (stay_id ~ '^[0-9]{1,20}$'),
  -- 'in': the travel day that takes her to the stay; 'out': the one that takes her away from it.
  leg text not null check (leg in ('in', 'out')),
  -- The day she travels instead; null means no travel day at all (she drives over, or stays on).
  day date,
  updated_at timestamptz not null default now(),
  primary key (user_id, stay_id, leg)
);

-- A clash she knows about and keeps, by its key (the kind and the ids of what clashes).
create table public.calendar_conflict_acks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  conflict_key text not null check (char_length(conflict_key) between 1 and 300),
  created_at timestamptz not null default now(),
  primary key (user_id, conflict_key)
);

alter table public.travel_day_moves enable row level security;
create policy "allowed owner can do everything" on public.travel_day_moves for all to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')))
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));

alter table public.calendar_conflict_acks enable row level security;
create policy "allowed owner can do everything" on public.calendar_conflict_acks for all to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')))
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));

grant select, insert, update, delete on public.travel_day_moves, public.calendar_conflict_acks
  to authenticated, service_role;
revoke all on public.travel_day_moves, public.calendar_conflict_acks from anon;
