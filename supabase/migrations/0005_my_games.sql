-- The games she chose to cover, picked one by one (team first, then game).
-- Replaces following whole teams: her calendar now shows only the games she covers.

create table public.my_games (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- ESPN event id.
  game_id text not null check (game_id ~ '^[0-9]{1,20}$'),
  -- ESPN id of the team she picked the game from; its schedule is where the game is read back from.
  team_id text not null check (team_id ~ '^[0-9]{1,4}$'),
  added_at timestamptz not null default now(),
  primary key (user_id, game_id)
);

alter table public.my_games enable row level security;
create policy "allowed owner can do everything" on public.my_games for all to authenticated
  using ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')))
  with check ((select auth.uid()) = user_id and (select public.is_email_allowed(auth.jwt() ->> 'email')));

grant select, insert, update, delete on public.my_games to authenticated, service_role;
revoke all on public.my_games from anon;
