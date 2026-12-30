-- Live windows: while she covers a game (from 30 minutes before tip-off until 2 hours after the final, by default)
-- the background Gemini jobs, the brief's trade cards and the commentator takes, leave the shared free quota to the
-- post-game tool. Every schedule tick (src/features/schedule/live.ts) reads the games people cover, works out the
-- windows ahead and stores them here with the brief's writer token (private.brief_writers, 0015_daily_brief.sql);
-- the jobs ask `live_busy_until`, which tells only when the window on now ends: no game, team or time ahead.

-- The windows ahead, merged so none overlap. Not reachable through the API.
create table private.live_windows (
  starts_at timestamptz primary key,
  ends_at timestamptz not null,
  check (ends_at > starts_at)
);

-- The games covered by anyone on the allowlist, with the team each was picked from (its schedule has the game),
-- for the tick to work the windows out.
create or replace function public.covered_game_refs(token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.check_brief_writer(token);
  return coalesce((
    select jsonb_agg(jsonb_build_object('game_id', g.game_id, 'team_id', g.team_id))
    from (
      select distinct m.game_id, m.team_id
      from public.my_games m
      join auth.users u on u.id = m.user_id
      where public.is_email_allowed(u.email)
    ) g
  ), '[]'::jsonb);
end;
$$;

-- Replaces the windows with `windows`: [{from, until}] (ISO times), as the tick worked them out.
create or replace function public.set_live_windows(token text, windows jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_brief_writer(token);
  if jsonb_typeof(windows) <> 'array' or jsonb_array_length(windows) > 200 then
    raise exception 'windows must be an array of at most 200' using errcode = '22023';
  end if;
  delete from private.live_windows where true;
  insert into private.live_windows (starts_at, ends_at)
  select (w ->> 'from')::timestamptz, max((w ->> 'until')::timestamptz)
  from jsonb_array_elements(windows) w
  group by 1;
end;
$$;

-- When the live window on now ends, or null when none is.
create or replace function public.live_busy_until(token text)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.check_brief_writer(token);
  return (select max(w.ends_at) from private.live_windows w where w.starts_at <= now() and w.ends_at > now());
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array['covered_game_refs(text)', 'set_live_windows(text, jsonb)', 'live_busy_until(text)'] loop
    execute format('revoke all on function public.%s from public', f);
    -- The token is the check; the app and the takes job call these with the publishable key.
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;
