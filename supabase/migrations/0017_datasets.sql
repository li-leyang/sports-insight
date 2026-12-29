-- Reference data the app used to read only from files committed in data/ (all-time records, team records, honors,
-- playoff history, coaching staffs, owners, salary lists, past transactions), kept fresh by a scheduled job
-- (.github/workflows/datasets.yml) that runs the sync scripts against their sources (Wikipedia, Wikidata, ESPN)
-- and stores each file here with the time its sources were read. The app reads the newer of this copy and the
-- committed file (src/lib/datasets.ts), so it works the same before this migration is applied.
-- Public NBA data, like box scores: anyone with the app's publishable key may read it; only holders of a dataset
-- token may write it, through save_dataset and dataset_failed.

create table public.datasets (
  -- The data file's name, e.g. "nba-records", "salaries-2027".
  key text primary key check (key ~ '^[a-z0-9-]{2,60}$'),
  -- The generated file as the sync script wrote it.
  data jsonb not null,
  -- When the file's sources were read (the oldest read, when the script used its cache).
  fetched_at timestamptz not null,
  -- The latest try to refresh it, and its error when it failed (cleared by the next success).
  attempted_at timestamptz not null default now(),
  error text check (length(error) <= 2000),
  check (octet_length(data::text) <= 8000000)
);

alter table public.datasets enable row level security;
create policy "anyone can read datasets" on public.datasets for select to anon, authenticated using (true);
grant select on public.datasets to anon, authenticated;
grant all on public.datasets to service_role;

-- Hashes (SHA-256, hex) of the tokens allowed to write datasets. Not reachable through the API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.dataset_writers (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  note text,
  created_at timestamptz not null default now()
);

create or replace function private.check_dataset_writer(token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if token is null or not exists (
    select 1 from private.dataset_writers w
    where w.token_sha256 = encode(sha256(convert_to(token, 'UTF8')), 'hex')
  ) then
    raise exception 'not allowed to write datasets' using errcode = '42501';
  end if;
end;
$$;

-- Stores a freshly synced file. A copy read from older sources than the stored one is refused, so a rerun from a
-- stale cache can never roll the data back.
create or replace function public.save_dataset(token text, key text, data jsonb, fetched_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_dataset_writer(token);
  if jsonb_typeof(data) <> 'object' then
    raise exception 'data must be a JSON object' using errcode = '22023';
  end if;
  if fetched_at > now() + interval '5 minutes' then
    raise exception 'fetched_at is in the future' using errcode = '22023';
  end if;
  insert into public.datasets as d (key, data, fetched_at, attempted_at, error)
  values (save_dataset.key, save_dataset.data, save_dataset.fetched_at, now(), null)
  on conflict on constraint datasets_pkey do update
    set data = excluded.data, fetched_at = excluded.fetched_at, attempted_at = now(), error = null
    where d.fetched_at <= excluded.fetched_at;
end;
$$;

-- Records a failed refresh: the stored copy stays, and the app shows its age with a warning.
create or replace function public.dataset_failed(token text, key text, error text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_dataset_writer(token);
  update public.datasets d
    set attempted_at = now(), error = left(coalesce(dataset_failed.error, 'failed'), 2000)
    where d.key = dataset_failed.key;
end;
$$;

revoke all on function public.save_dataset(text, text, jsonb, timestamptz) from public;
revoke all on function public.dataset_failed(text, text, text) from public;
grant execute on function public.save_dataset(text, text, jsonb, timestamptz) to anon, authenticated;
grant execute on function public.dataset_failed(text, text, text) to anon, authenticated;
