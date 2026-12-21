# Chap Travel operations

Production runs under Dokploy on the VPS. The Compose service reads a root-owned 0600 file at /opt/chap-travel/runtime.env, then drops to the node user. Deploy from main after lint, tests and build pass. The image build checks the complete HTTP workflow using an in-memory PostgreSQL instance and synthetic email responses. Never run the test against a live application or an active production checkout. Run npm run test:flow after npm run build in a dedicated working copy.

## Access

Admins manage team access and the destination library. All staff share agency contacts, costs, bookings, payments and proposals. When changing a password, resetting it or disabling a user, existing sessions lose database access. Public proposal URLs allow the holder to review and respond to the current sent version. Withdraw a proposal to hide it. Always duplicate before changing recipients. Expiry stops decisions but the URL can still display an expired offer.

## Mail and alerts

Configure RESEND_API_KEY, RESEND_FROM_EMAIL, CONTACT_EMAIL and ALERT_EMAIL privately on the VPS. Use an approved sender and internal recipients. Recreate the Compose container through Dokploy after edits. Submit a controlled inquiry and verify inbox receipt, sender and reply-to. Also check reset delivery and a proposal before relying on email for customers.

## Backup and restore

Install the scripts in /opt/chap-travel as root, mode 0700. The systemd timers are installed by install-timers.sh. Daily at 01:15 UTC backup.sh connects to the direct Neon endpoint with TLS verification and writes an encrypted custom-format public-schema dump in /var/backups/chap-travel. The encryption key is /etc/chap-travel/backup.key. Both are on this host. Arrange an independent, access-controlled key escrow and off-host storage before relying on this for VPS loss. Retention is about 14 days. Verify both timer status and disk space after server maintenance.

Every dump is restored to a disposable, network-disabled PostgreSQL 18 instance in memory. Re-run with /opt/chap-travel/backup.sh --verify. This checks the newest dump, an active administrator and the main tables. The restore uses 768 MiB of temporary database storage, so adjust the limit before the dataset outgrows it. For recovery, restore into a new empty isolated database first. Validate schema, counts and workflow, then switch the connection only after explicit approval. Never overwrite the live database during testing.

## Monitoring and rollback

Check systemctl list-timers 'chap-travel-*' and journalctl -u chap-travel-monitor -u chap-travel-backup. Every five minutes the monitor checks HTTPS, the database readiness endpoint, certificate lifetime, disk space, backup freshness and recent application errors. Status lives at /var/lib/chap-travel/monitor.json. Email is optional and requires the alert settings above. Host-local checks cannot detect a complete host outage while it is down. The GitHub Actions availability workflow separately checks the public sign-in page, HTTP redirect and database readiness on a 15-minute schedule. Scheduled jobs can be delayed. Confirm repository Actions notifications are enabled for the on-call account. This check does not require production credentials.

If application deployment fails, use the last successful Dokploy release or revert the corresponding Git change. Leave additive database columns in place. A rollback to a release without session version checking needs a new AUTH_SECRET to invalidate previously revoked tokens.
