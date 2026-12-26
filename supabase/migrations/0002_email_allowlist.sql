-- Only people on this list can create an account or use the app.
-- Add someone:    insert into public.allowed_emails (email) values ('name@example.com');
-- Remove someone: delete from public.allowed_emails where email = 'name@example.com';
-- Emails are stored lowercase; the check ignores case.

create table public.allowed_emails (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  added_at timestamptz not null default now()
);

-- No policies: clients can't read or change the list. Only the functions below (and the dashboard) can.
alter table public.allowed_emails enable row level security;

create or replace function public.is_email_allowed(candidate text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.allowed_emails where email = lower(btrim(candidate)));
$$;

-- The sign-in form asks before sending a link, so people who mistype get a clear answer.
revoke all on function public.is_email_allowed(text) from public;
grant execute on function public.is_email_allowed(text) to anon, authenticated;

-- Refuse to create accounts for anyone else, even through Supabase's API directly.
create or replace function public.enforce_email_allowlist()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_email_allowed(new.email) then
    raise exception 'Sign-up is limited to invited emails' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger enforce_email_allowlist
  before insert or update of email on auth.users
  for each row execute function public.enforce_email_allowlist();

-- Removing someone from the list cuts off their data at once, even with a still-valid session.
do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'events', 'trips', 'flights', 'hotels', 'social_accounts'] loop
    execute format('drop policy "owner can do everything" on public.%I', t);
    execute format(
      'create policy "allowed owner can do everything" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> ''email'')))
         with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> ''email'')))',
      t
    );
  end loop;
end $$;
