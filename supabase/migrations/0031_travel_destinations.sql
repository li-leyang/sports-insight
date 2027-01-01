-- Where a stay's travel out takes her (src/features/calendar/stays.ts, docs/calendar.md): home unless she chose
-- another city, say Chicago after a game in Denver. From there she travels on to her next stay, or home on a
-- 'back' travel day she can move like the others. Written to run on a database that already has 0025's rows, and
-- to run twice: it only adds.

-- The stay's travel out goes to this city instead of home. The place is looked up once, when she picks it.
create table if not exists public.travel_destinations (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The stay's id: the ESPN id of its first game.
  stay_id text not null check (stay_id ~ '^[0-9]{1,20}$'),
  -- English name, as the calendar shows it (translated for Chinese where it is a listed city).
  city text not null check (char_length(city) between 1 and 120),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  time_zone text not null check (char_length(time_zone) between 1 and 64),
  updated_at timestamptz not null default now(),
  primary key (user_id, stay_id)
);

alter table public.travel_destinations enable row level security;
drop policy if exists "allowed owner can do everything" on public.travel_destinations;
create policy "allowed owner can do everything" on public.travel_destinations for all to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')))
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));

grant select, insert, update, delete on public.travel_destinations to authenticated, service_role;
revoke all on public.travel_destinations from anon;

-- 'back': the travel day home from the city she went on to, moved or dropped like the others.
alter table public.travel_day_moves drop constraint if exists travel_day_moves_leg_check;
alter table public.travel_day_moves add constraint travel_day_moves_leg_check check (leg in ('in', 'out', 'back'));
