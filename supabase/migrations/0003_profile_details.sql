-- Profile details: name, phone, and loyalty program memberships (United MileagePlus, Marriott Bonvoy).
-- Loyalty programs have no public API, so the app stores the member number and status and shows them
-- where they help: on United flights and Marriott-brand hotels in Trips.

alter table public.profiles
  add column display_name text check (char_length(display_name) <= 100),
  add column phone text check (phone ~ '^\+?[0-9 ()-]{6,24}$'),
  add column united_number text check (united_number ~ '^[A-Za-z0-9]{4,20}$'),
  add column united_status text check (united_status in ('member', 'silver', 'gold', 'platinum', '1k')),
  add column marriott_number text check (marriott_number ~ '^[0-9]{6,20}$'),
  add column marriott_status text check (
    marriott_status in ('member', 'silver', 'gold', 'platinum', 'titanium', 'ambassador')
  );
