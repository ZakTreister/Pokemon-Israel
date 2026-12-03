# Registration integrations (Google Sheets)

## Management UX
- `/manage/integrations` lists integrations in a table, with add/edit navigation to `/manage/integrations/new` or `/manage/integrations/:id`.
- Save in place or save and close from the top or bottom of the editor. An incomplete named integration may be stored as a draft, with both manual and nightly sync blocked until a complete configuration is saved. Existing complete integrations remain compatible. A mapping must contain at least one real filter to be ready.
- The native multi-select includes **כל הערכים – ללא סינון** and an explicit clear action. Clearing a rule removes the condition instead of storing a wildcard or copying all current values; future values and blank source cells are included for that column. Other filters remain unchanged. Manual loading of filter values is retained.

## Approved flow
All integration configuration belongs in /manage/integrations (admin only), not the club tournament editor. One integration reads one spreadsheet and source tab; its mappings can target multiple future club tournaments. Columns and filter values are read dynamically, AND across rules and OR within a rule. No Grow-specific columns, values or IDs are hard-coded.

Google Sheets remains the source of contact email addresses. Do not persist addresses in MongoDB, logs, synchronization history or registration snapshots. Email state is independent from enrollment. Archived integrations are removed from the list and disabled; enrolled children and issued tickets are preserved. The general template is edited under /manage/integrations/email-template, with optional per-integration overrides. Preview and test use fictional registration details. Test tickets are not valid for attendance.

## Deployment prerequisites
- Enable Google Sheets API in Google Cloud, create a service account and share the source spreadsheet with the account as Viewer.
- Configure GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON in the backend secret environment (JSON service account credentials, never commit or expose to browser). Restart the backend.
- MongoDB must support transactions (replica set/Atlas). The import uses a database-wide sync lock; if a process dies during import, an administrator must verify no job is running and remove the stale global document from registration_sync_locks.
- Configure integration in admin UI, select tab, name/city/source ID/email columns, filter columns, mappings and run dry run. Then click sync without emails. The nightly schedule is 03:00 Asia/Jerusalem when enabled and backend is running.
- No email credentials are needed for import. Production environment and actual sheet access have not been verified.

## Identity and safety
Exact normalized name + same nonempty city + unique active candidate can auto-link. Other candidates (spelling, Hebrew vowel letters, middle names, transpositions of words, one edit) require review. No generated name variants are persisted. Explicitly approved matches can be reused when the same normalized name and city are seen and no contradictory exact candidate exists. New players require name and city. Source ledger is keyed by a hash of unique external ID or name/city/tournament if no external ID; ambiguous duplicate source rows or multiple mappings are counted as review but must be corrected in the integration/source (not auto-imported). A stable unique registration ID is strongly recommended; edits to source identity may require reconciliation. Do not remove registered children when a source row disappears.

## Attendance
Import automatically enables check-in for that club tournament. Staff can mark arrival manually using the existing participant manager. The first-round start endpoint includes only checked-in registrants when this flag is set. Existing non-integrated club and historical/team tournament behavior is unchanged.

## Manual participant removal and restoration
- Staff removal from the club roster removes the active participant and records a separate audit row (source, identity, name/city snapshot, removal time and staff actor). Matching imported registrations become removed, without modifying email delivery or ticket tokens.
- The tournament participant manager shows a collapsed removed list only when needed. Staff may restore before the first round while registration is open. Restoration restores the original registration source, clears arrival, preserves ticket and email state, and records actor/time. No email is sent by restoration.
- An unchanged removed external registration is counted separately in synchronization. A new source registration matching the removed player or exact normalized name/city is sent to review; the automatic and manual import paths cannot enroll the removed player until staff restore them. Existing legacy QR and self-registration paths cannot silently restore the same known identity.
- Roster and audit/ledger updates are transactional; removal and restoration use the same synchronization lock as import/email. A busy lock requires retry. Existing removals made before this change have no audit history and are not backfilled automatically.
- Removed participants are excluded from the active roster, attendance and email actions. A previously issued QR becomes valid again after restoration subject to the normal tournament and attendance rules.

## Ticket delivery
- Backend-only AWS_SES_REGION (eu-west-1), AWS_SES_FROM_EMAIL and existing AWS credentials; AWS_REGION for S3 is unchanged. SES v2 SendEmail with an inline PNG attachment, no external QR service. The sender must be verified and IAM authorized.
- Automatic email is off by default. When enabled, nightly sync (or explicit sync-and-send) sends only newly enrolled records, not pre-existing pending registrations. Send pending tickets explicitly in batches of up to 50; definite failures with no prior confirmed send can be retried in explicit batches of 50, oldest attempt first. Uncertain/interrupted sends and prior accepted deliveries are excluded from bulk retry; individual resend requires confirmation. Separate counters distinguish pending, accepted by SES, failed, and uncertain. Source diagnostics distinguish missing or duplicate keys, changed mappings/identity, missing email column, and missing or invalid recipient address without exposing addresses. The sheet is reread at send time, requiring a unique matching source key, same tournament and normalized identity. No address is stored. SES acceptance is not inbox delivery. Interrupted sends are uncertain and are never auto-retried.
- Staff can scan a random ticket token from the participant manager to mark an existing registrant arrived, before the first round. Camera scanning depends on browser BarcodeDetector support; manual code entry and keyboard scanners remain supported. No PII is encoded in QR. Tokens remain stable on resend and integration archive.

## Remaining scope
Production SES acceptance and real-device scanning require deployment verification. Bounce/complaint webhooks, robust source reconciliation/duplicate conflict review, live multi-staff refresh and late-arrival flow are not implemented here. 
