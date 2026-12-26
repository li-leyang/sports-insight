-- Personal data for the signed-in journalist.
-- Every table is private to its owner through row-level security.

create type public.event_type as enum ('travel', 'interview', 'key', 'personal');
create type public.social_platform as enum ('rednote', 'instagram', 'weibo', 'tiktok');
create type public.temperature_unit as enum ('C', 'F');

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  my_team_ids text[] not null default '{}',
  temperature_unit public.temperature_unit not null default 'F',
  updated_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  type public.event_type not null default 'personal',
  starts_on date not null,
  -- Local time as she typed it; null means all day.
  start_time time,
  ends_on date check (ends_on is null or ends_on >= starts_on),
  location text check (char_length(location) <= 200),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now()
);
create index events_user_date on public.events (user_id, starts_on);

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  city text check (char_length(city) <= 120),
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  created_at timestamptz not null default now()
);
create index trips_user_date on public.trips (user_id, starts_on);

create table public.flights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id uuid not null references public.trips (id) on delete cascade,
  airline text check (char_length(airline) <= 80),
  flight_number text check (char_length(flight_number) <= 20),
  from_airport text check (char_length(from_airport) <= 80),
  to_airport text check (char_length(to_airport) <= 80),
  -- Local wall-clock times at each airport, as printed on the ticket.
  departs_at timestamp not null,
  arrives_at timestamp,
  confirmation text check (char_length(confirmation) <= 40),
  created_at timestamptz not null default now()
);
create index flights_trip on public.flights (trip_id);

create table public.hotels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id uuid not null references public.trips (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  address text check (char_length(address) <= 300),
  check_in date not null,
  check_out date not null check (check_out >= check_in),
  confirmation text check (char_length(confirmation) <= 40),
  created_at timestamptz not null default now()
);
create index hotels_trip on public.hotels (trip_id);

create table public.social_accounts (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  platform public.social_platform not null,
  handle text check (char_length(handle) <= 100),
  profile_url text check (profile_url is null or profile_url ~ '^https://'),
  followers bigint check (followers is null or followers >= 0),
  followers_updated_at timestamptz,
  primary key (user_id, platform)
);

-- Row-level security: each user sees and changes only their own rows.
do $$
declare t text;
begin
  foreach t in array array['profiles', 'events', 'trips', 'flights', 'hotels', 'social_accounts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "owner can do everything" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t
    );
  end loop;
end $$;

-- A flight or hotel can only point at a trip owned by the same user.
create function public.check_trip_owner() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select 1 from public.trips where id = new.trip_id and user_id = new.user_id) then
    raise exception 'trip not found';
  end if;
  return new;
end $$;

create trigger flights_trip_owner before insert or update on public.flights
  for each row execute function public.check_trip_owner();
create trigger hotels_trip_owner before insert or update on public.hotels
  for each row execute function public.check_trip_owner();
