-- Flights and hotel stays read from booking emails (src/features/travel-import).
--
-- Any collector (Gmail sync, an uploaded .eml file, pasted text) hands the app a message; the app parses it
-- and calls one of the functions below, which keep a log of every message and write the flights and hotels.
-- The rules, all applied here in one transaction:
--   - The same message (Message-ID) is kept once; sending it again changes nothing.
--   - A booking is its confirmation code. A newer email about it wins; an older one arriving late is ignored.
--   - A booking or change email lists the booking's current segments: they are added or updated, and the
--     booking's segments it no longer lists are marked cancelled.
--   - A cancellation marks the booking (or the listed segments) cancelled. Nothing is ever deleted.
--   - Once the person edits an imported flight or hotel by hand, imports leave it alone.
--   - Each item joins the trip whose dates it falls in (a day either side counts), stretching the trip to
--     cover it; otherwise a trip is made for the email's dates.

create type public.trip_item_source as enum ('manual', 'email');
create type public.trip_item_status as enum ('confirmed', 'cancelled');
-- imported: wrote or changed something. unchanged: nothing new (or an older email). needs_review: looks like
-- a booking but couldn't be read. not_travel: no booking in it. ignored: the person dismissed it.
create type public.travel_import_status as enum ('imported', 'unchanged', 'needs_review', 'not_travel', 'ignored');

create table public.travel_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The email's Message-ID header (or the collector's own id when it has none).
  message_id text not null check (char_length(message_id) between 1 and 500),
  collector text not null check (collector in ('gmail', 'upload', 'paste')),
  -- The collector's id for the message, e.g. Gmail's message id.
  collector_ref text check (char_length(collector_ref) <= 200),
  from_address text check (char_length(from_address) <= 320),
  subject text check (char_length(subject) <= 500),
  -- The email's Date header, which orders emails about the same booking.
  sent_at timestamptz,
  received_at timestamptz not null default now(),
  -- The readable parts, kept so a message can be read again after a parser fix (attachments are not kept).
  html text check (octet_length(html) <= 2000000),
  text_body text check (octet_length(text_body) <= 1000000),
  -- schema.org reservations a collector handed over already structured, if any.
  structured jsonb,
  status public.travel_import_status not null,
  parser text check (char_length(parser) <= 40),
  -- What the import did: counts and one line per flight or hotel (see private.apply_travel_import).
  summary jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  unique (user_id, message_id)
);
create index travel_imports_user_received on public.travel_imports (user_id, received_at desc);
create index travel_imports_user_ref on public.travel_imports (user_id, collector_ref) where collector_ref is not null;

alter table public.travel_imports enable row level security;
create policy "allowed owner can read and delete" on public.travel_imports for select to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
create policy "allowed owner can delete" on public.travel_imports for delete to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
-- Rows are written only by the functions below.
grant select, delete on public.travel_imports to authenticated;
grant select, insert, update, delete on public.travel_imports to service_role;
revoke all on public.travel_imports from anon;

-- Where each flight and hotel came from, and its state.
do $$
declare t text;
begin
  foreach t in array array['flights', 'hotels'] loop
    execute format($f$
      alter table public.%1$I
        add column source public.trip_item_source not null default 'manual',
        -- The booking it belongs to, e.g. "flight:ABC123"; segments of a booking are replaced together.
        add column booking_key text check (char_length(booking_key) <= 120),
        -- The segment within the booking, e.g. "flight:ABC123:UA1234:2027-01-05"; one row per key.
        add column match_key text check (char_length(match_key) <= 200),
        add column status public.trip_item_status not null default 'confirmed',
        add column source_import_id uuid references public.travel_imports (id) on delete set null,
        add column source_sent_at timestamptz,
        -- Set when the person changes an imported item by hand; imports then leave it alone.
        add column edited_at timestamptz,
        add column updated_at timestamptz not null default now()
    $f$, t);
    execute format('create unique index %1$s_user_match on public.%1$I (user_id, match_key)', t);
    execute format(
      'create index %1$s_user_booking on public.%1$I (user_id, booking_key) where booking_key is not null', t);
  end loop;
end $$;

-- Keeps updated_at, and notes a hand edit of an imported item (any change not made by an import).
create function public.touch_trip_item() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  meta text[] := array['updated_at', 'edited_at', 'status', 'source_import_id', 'source_sent_at', 'created_at',
                       'trip_id', 'source', 'booking_key', 'match_key'];
begin
  new.updated_at := now();
  if old.source = 'email'
     and coalesce(current_setting('travel_import.applying', true), '') <> 'on'
     and (to_jsonb(new) - meta) is distinct from (to_jsonb(old) - meta) then
    new.edited_at := now();
  end if;
  return new;
end $$;

create trigger flights_touch before update on public.flights
  for each row execute function public.touch_trip_item();
create trigger hotels_touch before update on public.hotels
  for each row execute function public.touch_trip_item();

-- Gmail accounts linked for import. Not reachable through the API; the refresh token is encrypted by the app
-- (AES-256-GCM, key only in the app's environment), so this table alone can't read anyone's mail.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.gmail_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null check (char_length(email) <= 320),
  refresh_token_enc text not null check (char_length(refresh_token_enc) <= 4000),
  -- Gmail's history id after the last sync; the next sync reads only what came after it.
  history_id text check (history_id ~ '^[0-9]{1,30}$'),
  status text not null default 'active' check (status in ('active', 'needs_reconnect')),
  last_error text check (char_length(last_error) <= 500),
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  -- When the first look back through older mail (the last year) was finished.
  backfilled_at timestamptz,
  -- Set while a sync runs, so two syncs of one account don't overlap.
  sync_started_at timestamptz
);

-- Hashes (SHA-256, hex) of the server tokens allowed to sync on behalf of linked accounts (TRAVEL_SYNC_TOKEN).
create table private.travel_sync_writers (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  note text,
  created_at timestamptz not null default now()
);

create function private.check_sync_token(p_token text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_token is null or not exists (
    select 1 from private.travel_sync_writers w
    where w.token_sha256 = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  ) then
    raise exception 'not allowed to sync travel' using errcode = '42501';
  end if;
end $$;

-- The signed-in person, if still invited.
create function private.current_allowed_user() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_email_allowed(auth.jwt() ->> 'email') then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

-- A person with a still-invited email.
create function private.check_allowed_user(p_user uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.users u where u.id = p_user and public.is_email_allowed(u.email)) then
    raise exception 'unknown user' using errcode = '42501';
  end if;
end $$;

-- The trip whose dates overlap [p_start, p_end] with a day's margin either side, most overlap first.
create function private.trip_for(p_user uuid, p_start date, p_end date) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.trips
  where user_id = p_user and starts_on - 1 <= p_end and ends_on + 1 >= p_start
  order by least(ends_on, p_end) - greatest(starts_on, p_start) desc, starts_on
  limit 1;
$$;

create function private.stretch_trip(p_trip uuid, p_start date, p_end date) returns void
language sql security definer set search_path = '' as $$
  update public.trips set starts_on = least(starts_on, p_start), ends_on = greatest(ends_on, p_end)
  where id = p_trip and (starts_on > p_start or ends_on < p_end);
$$;

/*
 * Writes one parsed message into the person's trips. `p_parsed` comes from the app's parser (already
 * validated there):
 *   { trip: { name, city } | null,
 *     bookings: [ { key: "flight:ABC123" | null, cancelled: bool,
 *                   flights: [ { match_key, airline, flight_number, from_airport, to_airport, departs_at,
 *                                arrives_at, confirmation, cancelled } ],
 *                   hotels:  [ { match_key, name, address, check_in, check_out, confirmation, cancelled } ] } ] }
 * Returns { added, updated, cancelled, unchanged, kept, outdated, items: [ { type, label, day, action, trip_id } ] }.
 */
create function private.apply_travel_import(p_user uuid, p_import uuid, p_sent_at timestamptz, p_parsed jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_sent timestamptz := coalesce(p_sent_at, now());
  v_booking jsonb;
  v_item jsonb;
  v_key text;
  v_keys text[];
  v_start date;
  v_end date;
  v_span_start date;
  v_span_end date;
  v_new_trip uuid;
  v_trip uuid;
  v_row record;
  v_found boolean;
  v_items jsonb := '[]';
  v_added integer := 0;
  v_updated integer := 0;
  v_cancelled integer := 0;
  v_unchanged integer := 0;
  v_kept integer := 0;
  v_outdated integer := 0;
  v_label text;
  v_action text;
begin
  perform set_config('travel_import.applying', 'on', true);

  -- The dates the email's bookings cover, for a new trip.
  select min(d1), max(d2) into v_span_start, v_span_end from (
    select (f ->> 'departs_at')::timestamp::date as d1,
           coalesce((f ->> 'arrives_at')::timestamp::date, (f ->> 'departs_at')::timestamp::date) as d2
    from jsonb_array_elements(p_parsed -> 'bookings') b, jsonb_array_elements(b -> 'flights') f
    where not coalesce((b ->> 'cancelled')::boolean, false) and not coalesce((f ->> 'cancelled')::boolean, false)
    union all
    select (h ->> 'check_in')::date, (h ->> 'check_out')::date
    from jsonb_array_elements(p_parsed -> 'bookings') b, jsonb_array_elements(b -> 'hotels') h
    where not coalesce((b ->> 'cancelled')::boolean, false) and not coalesce((h ->> 'cancelled')::boolean, false)
  ) spans;

  for v_booking in select * from jsonb_array_elements(coalesce(p_parsed -> 'bookings', '[]')) loop
    v_key := nullif(v_booking ->> 'key', '');

    -- An older email about a booking already updated by a newer one changes nothing.
    if v_key is not null and (
      exists (select 1 from public.flights where user_id = p_user and booking_key = v_key and source_sent_at > v_sent)
      or exists (select 1 from public.hotels where user_id = p_user and booking_key = v_key and source_sent_at > v_sent)
    ) then
      v_outdated := v_outdated + 1;
      v_items := v_items || jsonb_build_object('type', 'booking', 'label', v_booking ->> 'confirmation',
                                               'action', 'outdated');
      continue;
    end if;

    -- The whole booking is cancelled.
    if coalesce((v_booking ->> 'cancelled')::boolean, false) then
      select array_agg(x ->> 'match_key') into v_keys from (
        select jsonb_array_elements(v_booking -> 'flights') x
        union all select jsonb_array_elements(v_booking -> 'hotels')
      ) listed;
      for v_row in
        select 'flight' as type, id, edited_at, status,
               concat_ws(' ', flight_number, concat_ws('-', from_airport, to_airport)) as label,
               departs_at::date as day, trip_id
        from public.flights
        where user_id = p_user and ((v_key is not null and booking_key = v_key) or match_key = any (v_keys))
        union all
        select 'hotel', id, edited_at, status, name, check_in, trip_id
        from public.hotels
        where user_id = p_user and ((v_key is not null and booking_key = v_key) or match_key = any (v_keys))
      loop
        if v_row.edited_at is not null then
          v_kept := v_kept + 1;
          v_action := 'kept';
        elsif v_row.status = 'cancelled' then
          v_unchanged := v_unchanged + 1;
          v_action := 'unchanged';
        else
          if v_row.type = 'flight' then
            update public.flights set status = 'cancelled', source_import_id = p_import, source_sent_at = v_sent
            where id = v_row.id;
          else
            update public.hotels set status = 'cancelled', source_import_id = p_import, source_sent_at = v_sent
            where id = v_row.id;
          end if;
          v_cancelled := v_cancelled + 1;
          v_action := 'cancelled';
        end if;
        v_items := v_items || jsonb_build_object('type', v_row.type, 'label', v_row.label, 'day', v_row.day,
                                                 'action', v_action, 'trip_id', v_row.trip_id);
      end loop;
      continue;
    end if;

    v_keys := '{}';

    -- Flights.
    for v_item in select * from jsonb_array_elements(coalesce(v_booking -> 'flights', '[]')) loop
      v_keys := v_keys || (v_item ->> 'match_key');
      v_start := (v_item ->> 'departs_at')::timestamp::date;
      v_end := coalesce((v_item ->> 'arrives_at')::timestamp::date, v_start);
      v_label := concat_ws(' ', v_item ->> 'flight_number',
                           concat_ws('-', v_item ->> 'from_airport', v_item ->> 'to_airport'));
      select id, trip_id, edited_at, source_sent_at, status, airline, flight_number, from_airport, to_airport,
             departs_at, arrives_at, confirmation
        into v_row
        from public.flights where user_id = p_user and match_key = v_item ->> 'match_key' for update;
      v_found := found;

      if coalesce((v_item ->> 'cancelled')::boolean, false) then
        if not v_found then
          v_action := 'not_found';
        elsif v_row.edited_at is not null then
          v_kept := v_kept + 1; v_action := 'kept';
        elsif v_row.status = 'cancelled' then
          v_unchanged := v_unchanged + 1; v_action := 'unchanged';
        else
          update public.flights set status = 'cancelled', source_import_id = p_import, source_sent_at = v_sent
          where id = v_row.id;
          v_cancelled := v_cancelled + 1; v_action := 'cancelled';
        end if;
        v_trip := case when v_found then v_row.trip_id end;
      elsif v_found then
        v_trip := v_row.trip_id;
        if v_row.edited_at is not null then
          v_kept := v_kept + 1; v_action := 'kept';
        elsif v_row.source_sent_at > v_sent then
          v_outdated := v_outdated + 1; v_action := 'outdated';
        elsif v_row.status = 'confirmed'
          and (v_row.airline, v_row.flight_number, v_row.from_airport, v_row.to_airport, v_row.departs_at,
               v_row.arrives_at, v_row.confirmation)
          is not distinct from
              (v_item ->> 'airline', v_item ->> 'flight_number', v_item ->> 'from_airport', v_item ->> 'to_airport',
               (v_item ->> 'departs_at')::timestamp, (v_item ->> 'arrives_at')::timestamp,
               v_item ->> 'confirmation') then
          update public.flights set source_import_id = p_import, source_sent_at = v_sent where id = v_row.id;
          v_unchanged := v_unchanged + 1; v_action := 'unchanged';
        else
          -- Moved outside its trip's dates: find it a trip again.
          if not exists (select 1 from public.trips t where t.id = v_trip
                         and t.starts_on - 1 <= v_end and t.ends_on + 1 >= v_start) then
            v_trip := coalesce(private.trip_for(p_user, v_start, v_end), v_trip);
          end if;
          perform private.stretch_trip(v_trip, v_start, v_end);
          update public.flights set
            trip_id = v_trip, airline = v_item ->> 'airline', flight_number = v_item ->> 'flight_number',
            from_airport = v_item ->> 'from_airport', to_airport = v_item ->> 'to_airport',
            departs_at = (v_item ->> 'departs_at')::timestamp, arrives_at = (v_item ->> 'arrives_at')::timestamp,
            confirmation = v_item ->> 'confirmation', status = 'confirmed', booking_key = v_key,
            source_import_id = p_import, source_sent_at = v_sent
          where id = v_row.id;
          v_updated := v_updated + 1; v_action := 'updated';
        end if;
      else
        v_trip := private.trip_for(p_user, v_start, v_end);
        if v_trip is null then
          if v_new_trip is null then
            insert into public.trips (user_id, name, city, starts_on, ends_on)
            values (p_user, left(coalesce(nullif(p_parsed #>> '{trip,name}', ''), 'Trip'), 200),
                    left(nullif(p_parsed #>> '{trip,city}', ''), 120),
                    least(coalesce(v_span_start, v_start), v_start), greatest(coalesce(v_span_end, v_end), v_end))
            returning id into v_new_trip;
          end if;
          v_trip := v_new_trip;
        end if;
        perform private.stretch_trip(v_trip, v_start, v_end);
        insert into public.flights (user_id, trip_id, airline, flight_number, from_airport, to_airport, departs_at,
                                    arrives_at, confirmation, source, booking_key, match_key, status,
                                    source_import_id, source_sent_at)
        values (p_user, v_trip, v_item ->> 'airline', v_item ->> 'flight_number', v_item ->> 'from_airport',
                v_item ->> 'to_airport', (v_item ->> 'departs_at')::timestamp,
                (v_item ->> 'arrives_at')::timestamp, v_item ->> 'confirmation', 'email', v_key,
                v_item ->> 'match_key', 'confirmed', p_import, v_sent);
        v_added := v_added + 1; v_action := 'added';
      end if;
      v_items := v_items || jsonb_build_object('type', 'flight', 'label', v_label, 'day', v_start,
                                               'action', v_action, 'trip_id', v_trip);
    end loop;

    -- Hotels.
    for v_item in select * from jsonb_array_elements(coalesce(v_booking -> 'hotels', '[]')) loop
      v_keys := v_keys || (v_item ->> 'match_key');
      v_start := (v_item ->> 'check_in')::date;
      v_end := (v_item ->> 'check_out')::date;
      v_label := v_item ->> 'name';
      select id, trip_id, edited_at, source_sent_at, status, name, address, check_in, check_out, confirmation
        into v_row
        from public.hotels where user_id = p_user and match_key = v_item ->> 'match_key' for update;
      v_found := found;

      if coalesce((v_item ->> 'cancelled')::boolean, false) then
        if not v_found then
          v_action := 'not_found';
        elsif v_row.edited_at is not null then
          v_kept := v_kept + 1; v_action := 'kept';
        elsif v_row.status = 'cancelled' then
          v_unchanged := v_unchanged + 1; v_action := 'unchanged';
        else
          update public.hotels set status = 'cancelled', source_import_id = p_import, source_sent_at = v_sent
          where id = v_row.id;
          v_cancelled := v_cancelled + 1; v_action := 'cancelled';
        end if;
        v_trip := case when v_found then v_row.trip_id end;
      elsif v_found then
        v_trip := v_row.trip_id;
        if v_row.edited_at is not null then
          v_kept := v_kept + 1; v_action := 'kept';
        elsif v_row.source_sent_at > v_sent then
          v_outdated := v_outdated + 1; v_action := 'outdated';
        elsif v_row.status = 'confirmed'
          and (v_row.name, v_row.address, v_row.check_in, v_row.check_out, v_row.confirmation)
          is not distinct from
              (v_item ->> 'name', v_item ->> 'address', (v_item ->> 'check_in')::date,
               (v_item ->> 'check_out')::date, v_item ->> 'confirmation') then
          update public.hotels set source_import_id = p_import, source_sent_at = v_sent where id = v_row.id;
          v_unchanged := v_unchanged + 1; v_action := 'unchanged';
        else
          if not exists (select 1 from public.trips t where t.id = v_trip
                         and t.starts_on - 1 <= v_end and t.ends_on + 1 >= v_start) then
            v_trip := coalesce(private.trip_for(p_user, v_start, v_end), v_trip);
          end if;
          perform private.stretch_trip(v_trip, v_start, v_end);
          update public.hotels set
            trip_id = v_trip, name = v_item ->> 'name', address = v_item ->> 'address',
            check_in = (v_item ->> 'check_in')::date, check_out = (v_item ->> 'check_out')::date,
            confirmation = v_item ->> 'confirmation', status = 'confirmed', booking_key = v_key,
            source_import_id = p_import, source_sent_at = v_sent
          where id = v_row.id;
          v_updated := v_updated + 1; v_action := 'updated';
        end if;
      else
        v_trip := private.trip_for(p_user, v_start, v_end);
        if v_trip is null then
          if v_new_trip is null then
            insert into public.trips (user_id, name, city, starts_on, ends_on)
            values (p_user, left(coalesce(nullif(p_parsed #>> '{trip,name}', ''), v_label, 'Trip'), 200),
                    left(nullif(p_parsed #>> '{trip,city}', ''), 120),
                    least(coalesce(v_span_start, v_start), v_start), greatest(coalesce(v_span_end, v_end), v_end))
            returning id into v_new_trip;
          end if;
          v_trip := v_new_trip;
        end if;
        perform private.stretch_trip(v_trip, v_start, v_end);
        insert into public.hotels (user_id, trip_id, name, address, check_in, check_out, confirmation, source,
                                   booking_key, match_key, status, source_import_id, source_sent_at)
        values (p_user, v_trip, v_item ->> 'name', v_item ->> 'address', (v_item ->> 'check_in')::date,
                (v_item ->> 'check_out')::date, v_item ->> 'confirmation', 'email', v_key, v_item ->> 'match_key',
                'confirmed', p_import, v_sent);
        v_added := v_added + 1; v_action := 'added';
      end if;
      v_items := v_items || jsonb_build_object('type', 'hotel', 'label', v_label, 'day', v_start,
                                               'action', v_action, 'trip_id', v_trip);
    end loop;

    -- The booking's segments this email no longer lists were changed away: mark them cancelled.
    if v_key is not null then
      for v_row in
        update public.flights set status = 'cancelled', source_import_id = p_import, source_sent_at = v_sent
        where user_id = p_user and booking_key = v_key and status = 'confirmed' and edited_at is null
          and not (match_key = any (v_keys)) and coalesce(source_sent_at, '-infinity') <= v_sent
        returning 'flight' as type, concat_ws(' ', flight_number, concat_ws('-', from_airport, to_airport)) as label,
                  departs_at::date as day, trip_id
      loop
        v_cancelled := v_cancelled + 1;
        v_items := v_items || jsonb_build_object('type', v_row.type, 'label', v_row.label, 'day', v_row.day,
                                                 'action', 'cancelled', 'trip_id', v_row.trip_id);
      end loop;
      for v_row in
        update public.hotels set status = 'cancelled', source_import_id = p_import, source_sent_at = v_sent
        where user_id = p_user and booking_key = v_key and status = 'confirmed' and edited_at is null
          and not (match_key = any (v_keys)) and coalesce(source_sent_at, '-infinity') <= v_sent
        returning 'hotel' as type, name as label, check_in as day, trip_id
      loop
        v_cancelled := v_cancelled + 1;
        v_items := v_items || jsonb_build_object('type', v_row.type, 'label', v_row.label, 'day', v_row.day,
                                                 'action', 'cancelled', 'trip_id', v_row.trip_id);
      end loop;
    end if;
  end loop;

  perform set_config('travel_import.applying', 'off', true);
  return jsonb_build_object('added', v_added, 'updated', v_updated, 'cancelled', v_cancelled,
                            'unchanged', v_unchanged, 'kept', v_kept, 'outdated', v_outdated, 'items', v_items);
end $$;

-- Keeps a message and writes what it says. `p_status` is the parser's verdict (imported when it found
-- bookings, needs_review or not_travel when it didn't). A message seen before returns { duplicate: true }.
create function private.ingest_travel_message(p_user uuid, p_message jsonb, p_parsed jsonb, p_status text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_summary jsonb := '{}';
  v_status public.travel_import_status := p_status::public.travel_import_status;
  v_sent timestamptz := (p_message ->> 'sent_at')::timestamptz;
begin
  insert into public.travel_imports (user_id, message_id, collector, collector_ref, from_address, subject, sent_at,
                                     html, text_body, structured, status, parser)
  values (p_user, p_message ->> 'message_id', p_message ->> 'collector', p_message ->> 'collector_ref',
          left(p_message ->> 'from_address', 320), left(p_message ->> 'subject', 500), v_sent,
          p_message ->> 'html', p_message ->> 'text_body', p_message -> 'structured', v_status,
          p_parsed ->> 'parser')
  on conflict (user_id, message_id) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id from public.travel_imports where user_id = p_user and message_id = p_message ->> 'message_id';
    return jsonb_build_object('id', v_id, 'duplicate', true);
  end if;

  if v_status = 'imported' then
    v_summary := private.apply_travel_import(p_user, v_id, v_sent, p_parsed);
    if (v_summary ->> 'added')::int + (v_summary ->> 'updated')::int + (v_summary ->> 'cancelled')::int = 0 then
      v_status := 'unchanged';
    end if;
    update public.travel_imports set status = v_status, summary = v_summary where id = v_id;
  end if;
  return jsonb_build_object('id', v_id, 'duplicate', false, 'status', v_status, 'summary', v_summary);
end $$;

-- Reads a kept message again (after a parser fix): same rules, with the new parse.
create function private.reapply_travel_import(p_user uuid, p_id uuid, p_parsed jsonb, p_status text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_import record;
  v_summary jsonb := '{}';
  v_status public.travel_import_status := p_status::public.travel_import_status;
begin
  select id, sent_at, received_at into v_import from public.travel_imports
  where id = p_id and user_id = p_user for update;
  if not found then
    raise exception 'import not found' using errcode = 'P0002';
  end if;
  if v_status = 'imported' then
    v_summary := private.apply_travel_import(p_user, p_id, coalesce(v_import.sent_at, v_import.received_at), p_parsed);
    if (v_summary ->> 'added')::int + (v_summary ->> 'updated')::int + (v_summary ->> 'cancelled')::int = 0 then
      v_status := 'unchanged';
    end if;
  end if;
  update public.travel_imports set status = v_status, summary = v_summary, parser = p_parsed ->> 'parser',
                                   updated_at = now()
  where id = p_id;
  return jsonb_build_object('id', p_id, 'duplicate', false, 'status', v_status, 'summary', v_summary);
end $$;

-- For the signed-in person: an uploaded or pasted email, a retry, dismissing a log entry, the Gmail link's state.
create function public.import_travel_message(p_message jsonb, p_parsed jsonb, p_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_message ->> 'collector' not in ('upload', 'paste') then
    raise exception 'collector not allowed' using errcode = '22023';
  end if;
  return private.ingest_travel_message(private.current_allowed_user(), p_message, p_parsed, p_status);
end $$;

create function public.retry_travel_import(p_id uuid, p_parsed jsonb, p_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return private.reapply_travel_import(private.current_allowed_user(), p_id, p_parsed, p_status);
end $$;

create function public.ignore_travel_import(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.travel_imports set status = 'ignored', updated_at = now()
  where id = p_id and user_id = private.current_allowed_user() and status in ('needs_review', 'not_travel');
end $$;

create function public.my_gmail_connection()
returns table (email text, status text, last_error text, connected_at timestamptz, last_synced_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.email, c.status, c.last_error, c.connected_at, c.last_synced_at
  from private.gmail_connections c where c.user_id = private.current_allowed_user();
$$;

-- For the app's server (TRAVEL_SYNC_TOKEN): link, read, sync and unlink Gmail accounts, and import their mail.
create function public.travel_sync_save_gmail(p_token text, p_user uuid, p_email text, p_refresh_token_enc text,
                                              p_history_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_sync_token(p_token);
  perform private.check_allowed_user(p_user);
  insert into private.gmail_connections (user_id, email, refresh_token_enc, history_id)
  values (p_user, p_email, p_refresh_token_enc, p_history_id)
  on conflict (user_id) do update
    set email = excluded.email, refresh_token_enc = excluded.refresh_token_enc, history_id = excluded.history_id,
        status = 'active', last_error = null, connected_at = now(), sync_started_at = null, backfilled_at = null;
end $$;

create function public.travel_sync_gmail_accounts(p_token text, p_user uuid default null)
returns table (user_id uuid, email text, refresh_token_enc text, history_id text, status text,
               last_synced_at timestamptz, backfilled_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_sync_token(p_token);
  return query
    select c.user_id, c.email, c.refresh_token_enc, c.history_id, c.status, c.last_synced_at, c.backfilled_at
    from private.gmail_connections c
    join auth.users u on u.id = c.user_id
    where (p_user is null or c.user_id = p_user) and public.is_email_allowed(u.email)
    order by c.last_synced_at nulls first;
end $$;

-- Starts a sync of one account unless another started in the last two minutes. True when this one may run.
create function public.travel_sync_claim_gmail(p_token text, p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  perform private.check_sync_token(p_token);
  update private.gmail_connections set sync_started_at = now()
  where user_id = p_user and (sync_started_at is null or sync_started_at < now() - interval '2 minutes');
  get diagnostics v_n = row_count;
  return v_n = 1;
end $$;

-- Ends a sync: the new history id (only forward), whether the look back is done, whether the link still works.
create function public.travel_sync_finish_gmail(p_token text, p_user uuid, p_history_id text, p_backfilled boolean,
                                                p_status text, p_error text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_sync_token(p_token);
  update private.gmail_connections set
    history_id = case
      when p_history_id is null then history_id
      when history_id is null or p_history_id::numeric > history_id::numeric then p_history_id
      else history_id end,
    backfilled_at = case when p_backfilled then coalesce(backfilled_at, now()) else backfilled_at end,
    status = p_status, last_error = left(p_error, 500), sync_started_at = null,
    last_synced_at = case when p_error is null then now() else last_synced_at end
  where user_id = p_user;
end $$;

-- Unlinks an account and returns its encrypted refresh token, so the app can revoke it at Google.
create function public.travel_sync_delete_gmail(p_token text, p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  perform private.check_sync_token(p_token);
  delete from private.gmail_connections where user_id = p_user returning refresh_token_enc into v_token;
  return v_token;
end $$;

-- Which of these collector ids (Gmail message ids) were already imported for the person.
create function public.travel_sync_known(p_token text, p_user uuid, p_refs text[]) returns setof text
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_sync_token(p_token);
  return query select collector_ref from public.travel_imports
    where user_id = p_user and collector_ref = any (p_refs);
end $$;

create function public.travel_sync_import(p_token text, p_user uuid, p_message jsonb, p_parsed jsonb,
                                          p_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_sync_token(p_token);
  perform private.check_allowed_user(p_user);
  if p_message ->> 'collector' <> 'gmail' then
    raise exception 'collector not allowed' using errcode = '22023';
  end if;
  return private.ingest_travel_message(p_user, p_message, p_parsed, p_status);
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.import_travel_message(jsonb, jsonb, text)',
    'public.retry_travel_import(uuid, jsonb, text)',
    'public.ignore_travel_import(uuid)',
    'public.my_gmail_connection()'
  ] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  -- The server calls these with the publishable key and no session (the scheduled sync), so anon too;
  -- each checks the server token first.
  foreach f in array array[
    'public.travel_sync_save_gmail(text, uuid, text, text, text)',
    'public.travel_sync_gmail_accounts(text, uuid)',
    'public.travel_sync_claim_gmail(text, uuid)',
    'public.travel_sync_finish_gmail(text, uuid, text, boolean, text, text)',
    'public.travel_sync_delete_gmail(text, uuid)',
    'public.travel_sync_known(text, uuid, text[])',
    'public.travel_sync_import(text, uuid, jsonb, jsonb, text)'
  ] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end $$;

revoke all on all functions in schema private from public, anon, authenticated;
