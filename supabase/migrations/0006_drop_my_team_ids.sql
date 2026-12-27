-- Following whole teams was replaced by picking games (0005). Run after the app version that reads
-- public.my_games is deployed, since earlier versions still read this column.
alter table public.profiles drop column my_team_ids;
