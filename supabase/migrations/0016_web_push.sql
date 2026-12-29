-- Web Push for Today's brief: each reader's devices, what she wants pushed and when, and what was sent.
-- The news job (src/features/push/deliver.ts) sends with the brief's writer token (0014_daily_brief.sql);
-- a reader manages her own devices and settings, as the policies below allow.

-- One row per device (browser or installed app) that allowed notifications: the push service's address and keys.
create table public.push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh text not null check (length(p256dh) between 20 and 200),
  auth text not null check (length(auth) between 8 and 100),
  -- The language its notifications are written in: the site's, when she turned them on.
  locale text not null default 'en' check (locale in ('en', 'zh')),
  -- "iPhone", "Chrome on Mac": so the settings can say which devices are on.
  device text check (length(device) <= 200),
  created_at timestamptz not null default now(),
  last_sent_at timestamptz
);

create index push_subscriptions_user on public.push_subscriptions (user_id);

-- What she wants pushed. A row appears when she first turns notifications on; the defaults are the app's.
create table public.push_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- The morning brief: the top stories in one notification, at `morning_at` her time.
  morning boolean not null default true,
  -- Official trades and signings.
  moves boolean not null default true,
  -- Injury status changes for stars and for teams in her games in the next three days.
  injuries boolean not null default true,
  -- Scoops from Shams Charania, Marc Stein, Jake Fischer and Chris Haynes.
  scoops boolean not null default true,
  morning_at time not null default '08:00',
  -- Breaking news waits for the morning brief in these hours (a trade still comes through).
  quiet_start time not null default '00:00',
  quiet_end time not null default '07:00',
  -- Her time zone (IANA), from the device, as the si-tz cookie has it.
  time_zone text not null default 'America/New_York' check (time_zone ~ '^[A-Za-z0-9_+/-]{1,64}$'),
  updated_at timestamptz not null default now()
);

-- What was pushed to whom: a story once (later outlets with it don't push it again), a morning brief once a day.
create table public.push_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- A story's id, "morning:2026-12-29" (her date), or "test:<time>".
  key text not null check (length(key) between 1 and 300),
  kind text not null check (kind in ('morning', 'breaking', 'test')),
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);

create index push_log_recent on public.push_log (user_id, sent_at desc);

alter table public.push_subscriptions enable row level security;
alter table public.push_settings enable row level security;
alter table public.push_log enable row level security;

create policy "allowed owner can do everything" on public.push_subscriptions for all to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')))
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
create policy "allowed owner can do everything" on public.push_settings for all to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')))
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
-- Her own log, read only (the settings show when the last one went out); only the news job writes it.
create policy "allowed owner can read" on public.push_log for select to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));

grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select, insert, update, delete on public.push_settings to authenticated;
grant select on public.push_log to authenticated;
grant all on public.push_subscriptions, public.push_settings, public.push_log to service_role;
revoke all on public.push_subscriptions, public.push_settings, public.push_log from anon;

-- Saves this device for the signed-in reader. A browser that another account had turned on moves to her (a shared
-- computer), which the policies alone can't do. Also keeps her time zone up to date and creates her settings.
create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_locale text,
  p_device text,
  p_time_zone text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null or not public.is_email_allowed(auth.jwt() ->> 'email') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id <> me;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth, locale, device)
  values (p_endpoint, me, p_p256dh, p_auth, p_locale, p_device)
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, locale = excluded.locale, device = excluded.device;
  insert into public.push_settings (user_id, time_zone) values (me, p_time_zone)
  on conflict (user_id) do update set time_zone = excluded.time_zone, updated_at = now();
end;
$$;

revoke all on function public.save_push_subscription(text, text, text, text, text, text) from public;
grant execute on function public.save_push_subscription(text, text, text, text, text, text) to authenticated;

-- For the news job: everyone with a device on, with her settings, her devices, the games she covers (ids and the
-- team each was picked from), how many breaking pushes she had in the last hour, her last morning brief's key and
-- when she first turned notifications on.
create or replace function public.push_targets(token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.check_brief_writer(token);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'user_id', s.user_id,
      'settings', to_jsonb(s) - 'user_id' - 'updated_at',
      'subscriptions', (
        select jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth,
                                            'locale', p.locale))
        from public.push_subscriptions p where p.user_id = s.user_id
      ),
      'games', coalesce((
        select jsonb_agg(jsonb_build_object('game_id', g.game_id, 'team_id', g.team_id))
        from public.my_games g where g.user_id = s.user_id
      ), '[]'::jsonb),
      'sent_last_hour', (
        select count(*) from public.push_log l
        where l.user_id = s.user_id and l.kind = 'breaking' and l.sent_at > now() - interval '1 hour'
      ),
      'last_morning', (
        select max(l.key) from public.push_log l where l.user_id = s.user_id and l.kind = 'morning'
      ),
      -- News from before she turned notifications on is never pushed to her.
      'subscribed_at', (select min(p.created_at) from public.push_subscriptions p where p.user_id = s.user_id)
    ))
    from public.push_settings s
    join auth.users u on u.id = s.user_id
    where public.is_email_allowed(u.email)
      and exists (select 1 from public.push_subscriptions p where p.user_id = s.user_id)
  ), '[]'::jsonb);
end;
$$;

-- Claims pushes before they are sent: `rows` is [{user_id, key, kind}]; returns the ones not sent before, so two
-- runs at once (or a story seen again) never push the same thing twice.
create or replace function public.push_claim(token text, rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  claimed jsonb;
begin
  perform private.check_brief_writer(token);
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 5000 then
    raise exception 'rows must be an array' using errcode = '22023';
  end if;
  with added as (
    insert into public.push_log (user_id, key, kind)
    select (r ->> 'user_id')::uuid, r ->> 'key', r ->> 'kind' from jsonb_array_elements(rows) r
    on conflict (user_id, key) do nothing
    returning user_id, key
  )
  select coalesce(jsonb_agg(jsonb_build_object('user_id', user_id, 'key', key)), '[]'::jsonb) into claimed
  from added;
  return claimed;
end;
$$;

-- After sending: devices the push service says are gone (404, 410) are dropped; the others are marked as used.
create or replace function public.push_sent(token text, delivered text[], gone text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_brief_writer(token);
  delete from public.push_subscriptions where endpoint = any (gone);
  update public.push_subscriptions set last_sent_at = now() where endpoint = any (delivered);
  delete from public.push_log where sent_at < now() - interval '30 days';
end;
$$;

-- The brief as Today shows it (brief_view), for the news job to write notifications from: the same stories and
-- injury changes, read with the writer token instead of a reader's session.
create or replace function public.push_brief(token text, stories_since timestamptz, changes_since timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.check_brief_writer(token);
  return public.brief_view(stories_since, changes_since, now(), now());
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array['push_targets(text)', 'push_brief(text, timestamptz, timestamptz)',
                           'push_claim(text, jsonb)', 'push_sent(text, text[], text[])'] loop
    execute format('revoke all on function public.%s from public', f);
    -- The token is the check; the app calls these with its publishable key.
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;
