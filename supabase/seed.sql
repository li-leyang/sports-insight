-- Local and CI only (`supabase start`): the email the end-to-end tests sign in with.
-- .test is a reserved domain, so this address can never receive mail.
insert into public.allowed_emails (email) values ('e2e@example.test') on conflict do nothing;

-- Local and CI only: the token the app uses to add box scores (BOX_SCORE_TOKEN=local-box-score-token).
insert into private.box_score_writers (token_sha256, note)
values (encode(sha256(convert_to('local-box-score-token', 'UTF8')), 'hex'), 'local and CI')
on conflict do nothing;

-- Local and CI only: the token the app's server syncs linked Gmail accounts with (TRAVEL_SYNC_TOKEN=local-travel-sync-token).
insert into private.travel_sync_writers (token_sha256, note)
values (encode(sha256(convert_to('local-travel-sync-token', 'UTF8')), 'hex'), 'local and CI')
on conflict do nothing;

-- Local and CI only: the token the app writes the Today brief with (BRIEF_WRITE_TOKEN=local-brief-token).
insert into private.brief_writers (token_sha256, note)
values (encode(sha256(convert_to('local-brief-token', 'UTF8')), 'hex'), 'local and CI')
on conflict do nothing;

-- Local and CI only: the token the dataset job writes with (DATASET_WRITE_TOKEN=local-dataset-token).
insert into private.dataset_writers (token_sha256, note)
values (encode(sha256(convert_to('local-dataset-token', 'UTF8')), 'hex'), 'local and CI')
on conflict do nothing;
