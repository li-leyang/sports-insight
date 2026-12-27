-- Where she lives, so games there need no travel and only game-day weather, and which holidays the
-- calendar shows. Defaults: San Francisco, both US and Chinese holidays shown.

alter table public.profiles
  add column home_city text not null default 'San Francisco' check (char_length(home_city) between 1 and 120),
  add column home_lat double precision not null default 37.77493 check (home_lat between -90 and 90),
  add column home_lon double precision not null default -122.41942 check (home_lon between -180 and 180),
  add column show_us_holidays boolean not null default true,
  add column show_cn_holidays boolean not null default true;
