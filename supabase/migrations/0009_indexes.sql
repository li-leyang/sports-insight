-- Indexes for the queries the app makes, and faster reads of box scores.
--
-- Trips loads all of a person's flights by departure and hotels by check-in. Row-level security limits
-- both to `user_id = auth.uid()`, but the tables were indexed only by trip, so every load scanned
-- everyone's rows. These indexes match the filter and the order. They also cover the user_id foreign
-- keys, so deleting an account no longer scans these tables either.
create index if not exists flights_user_departs on public.flights (user_id, departs_at);
create index if not exists hotels_user_check_in on public.hotels (user_id, check_in);

-- Each box score (about 6 KB of JSON) is stored compressed; LZ4 decompresses several times faster than the
-- default, and a season's read decompresses hundreds of them. It applies to rows as they are written;
-- the app rewrites older rows when it refreshes them.
alter table public.box_scores alter column data set compression lz4;

analyze public.flights;
analyze public.hotels;
