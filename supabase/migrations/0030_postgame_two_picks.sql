-- Post-game interviews, round 4 (src/features/postgame, docs/postgame.md), on top of 0029. Written to run on a
-- database that already has their rows: it only adds.
--
-- In a close game PR can assign one player on each team. The first pick stays in confirmed_player_id and
-- confirmed_team_id; the other team's pick, when there is one, goes in the columns below. Never two on one team,
-- and never a second without a first.

alter table public.postgame_sessions
  add column confirmed_other_player_id text check (confirmed_other_player_id ~ '^[0-9]{1,20}$'),
  add column confirmed_other_team_id text check (confirmed_other_team_id ~ '^[0-9]{1,4}$'),
  add column confirmed_other_at timestamptz,
  add constraint postgame_sessions_confirmed_other_check check (
    (confirmed_other_player_id is null) = (confirmed_other_team_id is null)
    and (confirmed_other_player_id is null
      or (confirmed_player_id is not null and confirmed_other_team_id <> confirmed_team_id))
  );
grant update (confirmed_other_player_id, confirmed_other_team_id, confirmed_other_at)
  on public.postgame_sessions to authenticated;
