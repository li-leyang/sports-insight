-- Which notifications each person has read (src/features/notifications), so a read item loses its dot on every
-- device she signs in on. Keys are the notification's own key, e.g. "trending:douyin:<id>"; an item is read when
-- she hovers it, taps it or scrolls it into view in the open list.
--
-- Notifications are about the next few days (the hot lists, the weather), so a daily job drops reads older than
-- 30 days; by then the item they marked is long gone.

create table public.notification_reads (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (char_length(key) between 1 and 300),
  read_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.notification_reads enable row level security;
create policy "allowed owner can do everything" on public.notification_reads for all to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')))
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));

grant select, insert, update, delete on public.notification_reads to authenticated, service_role;
revoke all on public.notification_reads from anon;

create or replace function private.purge_notification_reads(p_days integer default 30) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  delete from public.notification_reads where read_at < now() - make_interval(days => p_days);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke all on function private.purge_notification_reads(integer) from public, anon, authenticated;

-- Every day at 03:27 UTC. Scheduling again under the same name replaces the job, so this file can be run twice.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('purge-notification-reads', '27 3 * * *', 'select private.purge_notification_reads()');
