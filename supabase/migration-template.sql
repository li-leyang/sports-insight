-- A new migration: copy this file to supabase/migrations/NNNN_what_it_adds.sql, NNNN the next number after the
-- highest there (gaps stay gaps), and replace NNNN below with that number, without leading zeros.
--
-- What it adds and why, which code reads it (src/...), and docs it belongs to.
-- Written to run twice (create ... if not exists, create or replace, drop policy if exists) and on a database
-- that already has the rows of the migrations before it. Every new table gets row level security and grants.
-- See docs/operations.md, Migrations.

-- ...

-- Schema version: keep this last (docs/operations.md, Migrations). The Release workflow deploys no code that needs
-- this file until production has run it.
insert into public.applied_migrations (version) values (NNNN) on conflict (version) do nothing;
