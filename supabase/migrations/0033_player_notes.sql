-- Her private notes on players (src/features/player-notes): what a player likes, topics to avoid, family and
-- background, gossip and other notes, and interview tips. Each note is one entry of one kind, with the day she
-- noted it and an optional link to where it came from. Shown on the player's page, on the Notes page (searchable),
-- and beside the prep and post-game tools for the players in her games. Hers alone, read and written only while
-- her email is allowlisted, like the other personal tables. Never sent to a model. docs/features.md, Player notes.
--
-- Also an index for the player page's public off-court reports, read from the brief's news_items by player
-- (src/features/brief/store.ts, readPlayerReports).
--
-- Written to run twice, on a database that already has the rows of the migrations before it.
-- See docs/operations.md, Migrations.

create table if not exists public.player_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- ESPN athlete id.
  player_id text not null check (player_id ~ '^[0-9]{1,20}$'),
  -- likes: likes and hobbies; avoid: topics to avoid; background: family and background; gossip: gossip and other
  -- notes; interview_tips: how to interview him.
  kind text not null check (kind in ('likes', 'avoid', 'background', 'gossip', 'interview_tips')),
  body text not null check (length(btrim(body)) between 1 and 2000),
  -- The day she noted it (or the day it happened), in her own calendar.
  noted_on date not null default current_date,
  source_url text check (source_url is null or (source_url ~* '^https?://[^[:space:]]+$' and length(source_url) <= 2000)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists player_notes_by_player on public.player_notes (user_id, player_id, noted_on desc);

alter table public.player_notes enable row level security;
drop policy if exists "allowed owner can do everything" on public.player_notes;
create policy "allowed owner can do everything" on public.player_notes for all to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')))
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));
revoke all on public.player_notes from anon, authenticated;
grant select, insert, delete on public.player_notes to authenticated;
grant update (kind, body, noted_on, source_url, updated_at) on public.player_notes to authenticated;
grant all on public.player_notes to service_role;

-- The player page's public reports: the brief's items that name him.
create index if not exists news_items_players on public.news_items using gin (players);

-- Schema version: keep this last (docs/operations.md, Migrations). The Release workflow deploys no code that needs
-- this file until production has run it.
insert into public.applied_migrations (version) values (33) on conflict (version) do nothing;
