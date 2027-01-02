-- Which migrations production has, so a release never deploys code that reads a table the database doesn't have
-- yet (docs/operations.md, Migrations). Migrations are run by hand in the SQL editor, and code that needed one
-- was deployed before it was run more than once (0031's travel_destinations took Today and the calendar down).
--
-- Every migration from this one on ends by recording its own number in public.applied_migrations
-- (supabase/migration-template.sql). public.schema_version() answers the highest number reached without a gap,
-- and the Release workflow (scripts/check-schema-version.mjs) refuses to deploy while that is below the highest
-- migration in the repository. Anyone may call it with the publishable key: it says one number and nothing else.
--
-- This is the baseline: 0001 to 0031 are taken as run, so it refuses to run without 0031's table. Runs twice.

do $$
begin
  if to_regclass('public.travel_destinations') is null then
    raise exception 'Run supabase/migrations/0031_travel_destinations.sql first, then this file';
  end if;
end $$;

create table if not exists public.applied_migrations (
  -- The migration file's number: 32 for 0032_schema_version.sql.
  version integer primary key check (version >= 32),
  applied_at timestamptz not null default now()
);

-- Not reachable through the API; schema_version() reads it.
alter table public.applied_migrations enable row level security;
revoke all on public.applied_migrations from public, anon, authenticated;
grant all on public.applied_migrations to service_role;

-- The highest migration run with every one before it (from 32 on) run too, so a file skipped keeps it below the
-- ones after it; 31 before this file.
create or replace function public.schema_version() returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select min(n) - 1
  from generate_series(32, (select coalesce(max(version), 31) + 1 from public.applied_migrations)) as n
  where not exists (select 1 from public.applied_migrations m where m.version = n);
$$;

revoke all on function public.schema_version() from public;
grant execute on function public.schema_version() to anon, authenticated, service_role;

-- Schema version: keep this last (docs/operations.md, Migrations).
insert into public.applied_migrations (version) values (32) on conflict (version) do nothing;
