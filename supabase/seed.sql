-- Local and CI only (`supabase start`): the email the end-to-end tests sign in with.
-- .test is a reserved domain, so this address can never receive mail.
insert into public.allowed_emails (email) values ('e2e@example.test') on conflict do nothing;
