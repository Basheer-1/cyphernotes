# Self-registration deployment and rollback — approval required

No production migration, roster import, Auth/email change, student-gate activation or public deployment was performed. Continue reviewing the existing feature branch. Do not merge it or change production until the owner approves the exact release, low-assurance claim model, SMTP plan and acceptance results.

## Isolated sequence

1. Review both student migrations (`20261109041920_student_access.sql` then `20261109050359_student_self_registration.sql`) alongside the existing history; do not skip the first. Use a separate local/test Supabase project. No Docker/Postgres service was available here; PGlite used minimal synthetic Auth/Storage schemas.
2. Apply all reviewed migrations there. Deploy test `student-auth` and updated `note-media` to that project only, with sending gates false. Run hosted advisors and direct anon/unverified/student/contributor/admin API tests. New student schema has not been applied to production.
3. Validate the private roster with explicit `--exclude-row 1889`. Import only directory metadata after separate import approval. Use the synthetic template initially. Do not bulk pre-provision/bind emails with the retired script.
4. Configure an approved test SMTP/sender/template and exact OTP/provider throttles as in EMAIL.md. No paid upgrade is implicit. Enable only the test broker's self-registration approval and OTP gates after acknowledging the claim limitation and verifying sender/quota settings.
5. Deploy a protected test frontend with test-only configuration; keep Preview protection enabled. Test real first registration (no canonical bind before OTP), returning login with alternate email ignored, expired/wrong/replayed code, duplicate email/ID, two competing claims, partial delivery/provision failure, admin suspension/reset/recovery, native/session expiry, persistence/logout, direct REST/media/PDF denial, staff upload/convert/publish/search/Contact regression, keyboard/screen reader and mobile themes.
6. Run lint, app/Edge TypeScript, build, dependency/secret scans, `test:students`, `test:students:db`, `test:security`, `test:auth:http`, `test:auth:routes` and existing unit/conversion regressions. The historical test:security baseline deliberately excludes both student migrations. test:students:db first verifies the old policy, then applies the new migration and tests final self-registration, including concurrent caller promises.

## Production cutover — not authorized yet

After explicit approval and staging acceptance, schedule maintenance/back up securely. Apply the additive student migrations and reader-authorized Edge signer before promoting the compatible frontend; old public reader code will fail closed against new RLS during transition. Keep sending off until the approved roster, sender, native OTP settings, provider quotas and risk acceptance are confirmed. Import upserts must preserve all existing notes/users/claims. Do not change public-launch/protection settings automatically. Monitor redacted delivery/abuse metrics and database/Auth-user/recovery-queue growth.

## Rollback

Before deployment, revise/abandon this branch with production untouched. After any partial cutover, disable OTP sending and keep education closed while fixing the compatible build. Preserve student tables/verified associations/audit history; do not drop records or delete Auth users/PDFs to roll back. A frontend-only rollback to the older anonymous client fails closed against the new RLS. Prefer roll-forward recovery. Restoring public note access is a separate explicit owner authorization, not an automatic rollback.

After verified self-registrations exist, do not revert to the earlier pre-associated-email routines or manually copy candidate emails into registered/verified fields. Keep the self-registration restrictions and verified bindings, suspend access as needed, and recover through reviewed admin controls. Any provider configuration restoration must come from securely reviewed settings, never secrets committed to Git.
