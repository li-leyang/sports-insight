# Travel from email

Booking emails go through one pipeline (`src/features/travel-import`), whether from Gmail, an uploaded `.eml` file or pasted text.
Everything runs in the app's own code, with no paid service and no AI.

## Reading an email

1. schema.org markup (JSON-LD or microdata `FlightReservation` and `LodgingReservation`);
2. otherwise a reader for the brand's own layout (`parse/brands.ts`), picked by sender or, for forwarded or pasted emails, by wording;
3. otherwise, if it still looks like a booking, it is logged as **Couldn't read**, to retry after a parser fix or dismiss.

## Applying it

The database applies the result (`private.apply_travel_import`, migration `0012`):

- each email is stored once per user by Message-ID, so a repeat changes nothing;
- items are keyed by booking and flight or stay, and a newer email wins;
- an email listing a booking's flights replaces them, marking any it no longer lists cancelled;
- a cancellation marks items cancelled (crossed out on Trips, left off the calendar), never deletes them;
- a flight or hotel edited by hand is never changed by an import;
- an item joins the trip whose dates cover it (a day's margin either side), else a new trip named after the destination;
- times stay the local times printed in the email.

## Gmail

- The link asks only for `gmail.readonly`.
- The refresh token is encrypted (AES-256-GCM, `GMAIL_TOKEN_KEY`) in `private.gmail_connections`, reachable only through token-guarded functions.
- Every tick of the schedule (`/api/tick`, every 15 minutes) syncs, and `/api/travel/gmail/sync` runs it by hand; opening Trips or tapping **Check now** syncs too.
- Each sync reads Gmail's history since the last one; the first looks back a year, up to 300 emails.
- **Disconnect** revokes the grant at Google and deletes the token.
- An email's HTML and text are kept 90 days for re-reading after a parser fix, then cleared by a daily `pg_cron` job (migration `0014`).
- Without the Gmail settings, Trips still offers **Add from an email**.
- Setup is in [operations.md](operations.md#gmail).

## Testing parsers

- Parsers are tested on made-up emails in `tests/fixtures/travel-emails/`.
- To check real ones, save them as `.eml` in `tests/fixtures/travel-emails/private/` (ignored by git) and run `npm run test:emails`.
- The privacy policy (`src/features/legal/privacy.ts`) describes this pipeline, and `tests/unit/legal.test.ts` checks the Gmail scope, senders and retention it states.
