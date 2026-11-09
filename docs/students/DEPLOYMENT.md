# Deployment and rollback — STOP for owner approval

Do not merge this feature branch, deploy its Edge Functions, apply the student migration, change production Auth/template/SMTP settings, import the real roster or enable OTP flags without separate owner approval. No public launch/protection setting is changed by this feature delivery. Existing production public beta remains unchanged until that approval.

## Review and isolated acceptance first

1. Review code, SQL and service-only grants on `feature/student-email-otp`. Use a separate local/test Supabase project and protected test deployment; never point destructive tests at production. No real roster is required for security tests.
2. Apply all migrations only to the isolated project. Deploy its `student-auth` and updated `note-media` functions. Keep the student gates false initially. The current production note-media function is still the old public-reader version; changing only Next routes would NOT secure direct media calls.
3. Privately validate the CSV and obtain independently authorized ID↔email evidence. Fix invalid rows; never guess an address. Import/provision only synthetic fixtures first.
4. Configure approved test SMTP, template, six-digit codes/300second TTL, resend/provider throttles and exact origins. Review quotas and potential costs; no automatic upgrade.
5. Set a fresh test broker credential in Next/Edge privately. After test-data authorization and SMTP checks, explicitly enable both Edge gates and the Next OTP gate in the isolated environment only.
6. Run README checks plus `test:students`, `test:students:db`, `test:auth:http`, `test:auth:routes`. The historical `test:security` suite intentionally verifies pre-student migrations as a baseline; `test:students:db` applies **all** migrations and tests the final restricted policy. Neither uses production data.
7. Manually accept a real dummy-mailbox OTP through the protected test site, greeting, resend, wrong/expired/replayed OTP, per-ID/site/attempt limits, persistence, all-device sign-out, operator revocation, direct REST/Edge/storage denial, student/contributor/admin separation, upload/convert/publish/search/Contact regression, narrow mobile layouts, keyboard/screen reader and both themes. Never paste session tokens into reports.

## Coordinated production cutover (not performed)

After owner approves the exact commit, independently authorized roster and email/provider plan, schedule a short maintenance window. Back up database/provider configuration through an approved secure process; do not export private data into Git. Keep staff credentials/records intact. Apply the reviewed additive migration, deploy the reader-authorized media signer and broker with sending still off, verify anonymous direct database/media denial, then deploy the approved Next build. Old anonymous browse code will intentionally fail closed against new RLS during cutover. Configure/import/provision the approved roster without deleting existing rows. Enable sending only after all association/provider gates pass. Run non-destructive acceptance and monitor redacted metrics.

No public Vercel bypass links are necessary. Keep Preview deployments protected. Do not change CYPHERNOTES_PUBLIC_LAUNCH or production protection settings as part of this feature without a separately reviewed reason and approval.

## Rollback

Before cutover, abandon/revise the feature branch: production is untouched. After a partially applied cutover, disable student email sending first and keep educational access closed. Preserve the additive private tables and directory; do not drop tables, erase users or undo existing migrations. Retain reader-authorized RLS and Edge signing restrictions while fixing/redeploying the application. Rolling back just Next code to the previous anonymous data client will fail closed until a compatible build is restored; staff administration remains available. Prefer roll-forward recovery.

Reopening anonymous notes would be a separate authorization-policy decision requiring explicit owner approval; it is NOT an automatic rollback. Restore prior Auth templates/SMTP only from securely reviewed configuration, and revoke any compromised grants/credentials through the approved incident process. Never roll back by deleting real notes, Auth users or Storage objects.
