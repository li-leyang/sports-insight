-- Teams whose whole schedules the calendar shows beside the games she covers (ESPN team ids). None by default.

alter table public.profiles
  add column calendar_team_ids text[] not null default '{}'
    check (cardinality(calendar_team_ids) <= 30);
