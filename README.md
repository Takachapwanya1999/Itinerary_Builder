# ChapTech Itinerary Builder

The approved ChapTech artwork lives in [public/brand](public/brand). Use the horizontal dark-background logo for the travel workspace and proposal headers, and the standard logo on white. Preserve the artwork proportions and leave at least a quarter of the symbol height clear on each side.

## Local development

1. Install dependencies with `npm install`.
2. Add the Neon connection string to `.env.local` as `DATABASE_URL=...`.
3. Configure `AUTH_SECRET` with a random value of at least 32 characters and set a separate random `INITIAL_SETUP_KEY`. Keep both secret and use the same values across all app instances.
4. Configure `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and `CONTACT_EMAIL` for proposal delivery, account recovery, and public destination inquiries. Set `NEXT_PUBLIC_SITE_URL` to the canonical public URL in production so emailed links use the correct host.
5. Run `npm run db:check` to verify the database connection.
6. Start the app with `npm run dev`.

On the first run, open `/setup`, enter the `INITIAL_SETUP_KEY`, and create the initial administrator account.
The one-time setup is enforced by a database unique index, so only one initial
administrator can be created. Sign in at `/signin`. Administrators can create
consultant accounts under **Team access**; there is no public registration.

Staff sessions use an eight-hour, signed, HTTP-only, same-site cookie. Passwords
are stored as bcrypt hashes. Sign-in attempts are locked for 15 minutes after
five unsuccessful attempts. Deactivating a staff account immediately blocks
its API access.

Client proposal links remain public by design so clients can review and approve
them without a staff account. Keep proposal links private and share them only
with their intended recipients.

The app creates its PostgreSQL tables on the first API request. It imports the
existing ignored `data/store.json` once when present, or seeds the example
destinations on a new database. The database connection string must remain in
environment configuration and must not be committed.

The public destination catalog is available at `/destinations`. Staff can manage
proposals, send them to clients, and update account details from the workspace.
Password reset links expire after 30 minutes and can be requested once per minute
per account.

## Agency workflow

Use the Next.js workspace for day-to-day operations. The optional Express service has separate accounts and storage. No Express process is required for proposals, PDF downloads, invoices or payments.

- In **Agency desk**, review inquiries and create a proposal from a contact. Inquiries are saved even if email alerts fail. Supplier contacts and dated reminders are internal. Check Reminders for outstanding quotes.
- In the builder, choose a currency before entering prices. Changing currency relabels amounts without conversion. Supplier cost is the total cost for the party. For new quotes the browser can recover a local draft in the same tab. Save explicitly before closing the tab.
- Save a draft, then preview it in Proposals. Set a positive total and add an itinerary before publishing. **Publish link** makes the proposal available without sending an email. Open it to copy the link or initiate WhatsApp sharing. Anyone with the link can respond while it is sent and unexpired. Expiry dates end at midnight UTC after the selected day.
- Withdraw a sent offer before editing. A change request can be edited directly. Reusing an existing proposal preserves its URL, so always duplicate for a different recipient. Approved and declined proposals are locked. Staff can inspect previous revisions.
- Confirm an approved proposal in **Agency desk → Bookings**. Record payments already received with unique references. This ledger does not charge cards or reserve inventory. Invoice downloads are staff-only. Review totals per currency under Reports.
- All active staff share the agency workspace, including cost and payment data. Review access before inviting consultants. Keep identity documents and card data out of notes.
- New tables are created automatically on the first database request. Back up the database before rolling out. Configure the email settings and test with an internal recipient before sending client links. On Windows with a managed certificate chain, Node 22.17 can use the OS trust store with `node --use-system-ca --env-file=.env.local scripts/check-database.mjs`.
- Run `npm test`, `npm run lint`, `npm run build` and `npm run api:build` to verify changes.

## Standalone Express API

This repository also contains a separate Express + TypeScript + MongoDB API in
`src/`. It runs independently of the Next.js application and uses its own
MongoDB database; it does not replace the existing Neon-backed app.

1. Copy `.env.example` to `.env` and configure `MONGODB_URI`, a random
   `JWT_SECRET` of at least 32 bytes, `PORT`, and the frontend origins in
   `ALLOWED_ORIGINS` (comma-separated).
2. Run `npm run api:dev` to start the API on the configured port (default 4000).
3. Run `npm run api:build` to type-check and compile it to `dist/`, then
   `npm run api:start` to run the compiled API.

The API starts listening before MongoDB connects. If the initial connection fails, it retries. `GET /health` returns 503 until MongoDB and index initialization are ready, then returns 200.

The API exposes `/api/auth/register`, `/api/auth/login`, and authenticated
`/api/itineraries` CRUD and PDF export endpoints. Public registration always
creates an `agent`; do not accept a role from the request. To provision an
administrator, use a separately controlled database administration process.
The built-in rate limiter uses in-memory storage, so configure a shared store
and your hosting provider's trusted-proxy settings before using multiple API
instances.
