-- How long the body of an imported booking email is kept (see the privacy policy, /privacy).
--
-- travel_imports keeps each email's HTML, text and schema.org markup so it can be read again after a parser fix.
-- After 90 days that is no longer useful, so a daily job clears them. The flights and hotels the email made stay,
-- and so does its log line (sender, subject, date and what it did), which keeps the same email from being
-- imported twice. The app hides "Try again" on entries this old (EMAIL_BODY_DAYS in src/features/travel-import).

create or replace function private.purge_travel_email_bodies(p_days integer default 90) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  update public.travel_imports set html = null, text_body = null, structured = null
  where received_at < now() - make_interval(days => p_days)
    and (html is not null or text_body is not null or structured is not null);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke all on function private.purge_travel_email_bodies(integer) from public, anon, authenticated;

-- Every day at 03:17 UTC. Scheduling again under the same name replaces the job, so this file can be run twice.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('purge-travel-email-bodies', '17 3 * * *', 'select private.purge_travel_email_bodies()');

-- Emails already older than 90 days are cleared now rather than at the first run.
select private.purge_travel_email_bodies();
