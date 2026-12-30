-- More kinds of calendar event: a team's practice, a game she goes to without covering it, and anything else.
-- Each value is added on its own; Postgres can't use a new enum value in the same transaction that adds it.
alter type public.event_type add value if not exists 'practice';
alter type public.event_type add value if not exists 'other_game';
alter type public.event_type add value if not exists 'other';
