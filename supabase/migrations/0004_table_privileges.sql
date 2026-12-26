-- Explicit table privileges. Newer Supabase projects no longer grant the API roles access to new tables
-- automatically, so without this the app can't read or save anything even with row-level security in place.
-- Row-level security still decides which rows each person sees; these grants only open the tables to it.

grant usage on schema public to anon, authenticated, service_role;

-- Signed-in people work with their own rows (see the "allowed owner" policies).
grant select, insert, update, delete
  on public.profiles, public.events, public.trips, public.flights, public.hotels, public.social_accounts
  to authenticated;

-- Admin tasks (the dashboard, end-to-end test setup) manage everything, including the invite list.
grant select, insert, update, delete
  on public.profiles, public.events, public.trips, public.flights, public.hotels, public.social_accounts,
     public.allowed_emails
  to service_role;

-- Visitors who aren't signed in get nothing; they only call public.is_email_allowed (granted in 0002).
revoke all
  on public.profiles, public.events, public.trips, public.flights, public.hotels, public.social_accounts,
     public.allowed_emails
  from anon;
