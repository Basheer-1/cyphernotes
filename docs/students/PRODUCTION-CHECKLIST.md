> Current authorized release status: [FINAL-RELEASE-STATUS.md](FINAL-RELEASE-STATUS.md). Older approval/checkpoint text below is historical; production remains unchanged pending recoverable backup and secure setup.

# Student-only production release checklist — NOT AUTHORIZED

Prepared 9 November 2026 (Asia/Karachi). This is an operator plan, not permission to run it. Keep the existing public beta, production database policies, records, Auth/SMTP and deployments unchanged until the owner approves the exact release. No merge, production import, migration or release was performed while preparing this checklist.

## 1. Close staging acceptance blockers first

- [ ] Dedicated staging administrator and contributor Auth accounts exist, separate from the verified student identity; provision login-capable accounts through Supabase Auth administration, not hand-written managed Auth records or temporary privileged test endpoints. Never reuse production passwords/accounts or promote the owner's student identity for convenience.
- [ ] Native staff login, contributor own-draft restrictions, admin-only publication, peer-draft denial and student/admin separation pass in the protected hosted application.
- [ ] Upload a synthetic PDF, render every page to WebP, finalize the exact render, publish as admin, and read as a verified student. Keep drafts and original PDFs inaccessible to students/anonymous clients. Exercise signed page URL issuance, expiry after approximately 60 seconds, revocation and lazy rendering/watermarks using actual hosted file bytes.
- [ ] An independent staging Turnstile widget is configured with the exact protected hostname. Contact submission appears in the staging Admin Inbox; invalid/expired/reused tokens fail, form text survives a failed submission, and retry obtains a fresh token. Official test keys alone do not certify real bot protection or replay behavior.
- [ ] Mobile/reflow, light/dark, keyboard/focus, console/hydration and accessibility checks pass. Distinguish local fixtures, actual hosted desktop, emulation and physical devices in the report. Do not infer Lighthouse scores from build success or visual review.
- [ ] Native code expiry/replay/attempt exhaustion, duplicate claims and contention/recovery gaps have documented results or explicit owner risk disposition. Never test destructive cases on production.
- [ ] Lint, application/Edge TypeScript, production build, security/SQL/role/Contact/media/conversion regressions and dependency/secret scans pass on the exact runtime tree.

Already established: protected hosted first and returning mailbox login; correct directory greeting; logout grant revocation; native hosted SQL assertion suite; anonymous REST/search/admin/broker/media denials. See HOSTED-ACCEPTANCE-REPORT.md for the current scope and blockers. This does not waive unchecked items above.

## 2. Approve the concrete release

- [ ] Owner explicitly approves the final feature commit/runtime tree, the production project, the two student migrations, 4,944-row metadata-only import with physical row 1889 excluded, production SMTP/sending, student-only authorization and production deployment.
- [ ] Owner acknowledges that email OTP proves mailbox control only: someone knowing another person's unclaimed approved Student ID can claim it. Admin dispute review and safe recovery are required; no strong university-identity claim is made.
- [ ] Confirm the sending plan without upgrading billing. Brevo Free's current 300/day allowance and application's 200/day/60-hour request budget mean at least 25 days for 4,944 first sends without retries. Returning/resend/direct native Auth traffic consumes capacity too.
- [ ] Resolve sender/domain deliverability readiness; a verified Gmail sender does not authenticate gmail.com's DKIM/DMARC for this app. Review provider activation, spam placement and rate limits. Do not purchase a domain/plan or modify university DNS implicitly.

## 3. Production inventory and recoverable baseline — only after approval

- [ ] Reconfirm targets: production Supabase qwfofzydcypusgylukdr; production Vercel prj_wvB0XnUm1BThDbIBUDYNBjLH3RIQ. Never promote a build pointing to staging crnyufertisulscgvfle.
- [ ] Record current main commit, active deployment/aliases, RLS policies/grants, private bucket flags, function versions, Auth settings, SMTP and environment-variable names/scopes. Do not print secret values or include personal data in release logs.
- [ ] Make and verify an encrypted, access-restricted logical backup of affected production database/schema and relevant ownership/session records. Preserve Auth and Storage through the appropriate supported backup process; a database dump alone is not a backup of PDF object bytes. Confirm retrieval/restore responsibility before maintenance. Do not rely on unverified free-tier automatic backups.
- [ ] Record notes/users/files/contacts/verified bindings counts and a private ownership baseline. Never put the roster, directory email/name values, tokens or backups in Git or public artifacts.
- [ ] Review production migration history/schema before running anything. Hosted attribution/lecturer timestamps differ from source history; do not replay completed baseline migrations based solely on filename mismatch. Only reviewed pending student migrations are intended: 20261109041920_student_access.sql then 20261109050359_student_self_registration.sql.

## 4. Fail-closed cutover order — not executed here

1. Enter approved maintenance/release window. Keep public launch/protection state changes within the owner's explicit approved plan. A frontend maintenance page alone does not secure a directly callable old Edge signer.
2. Update the production media signer to the reviewed reader-authorized version before reopening content. It must deny anonymous access and fail closed while student profile/grant routines are unavailable; retain valid staff authorization. Previously issued page URLs may survive until their approximately 60-second expiry.
3. Apply the two reviewed student migrations in order. Each transaction must succeed; verify RLS/EXECUTE/table grants and empty-search-path definers, private buckets and role boundaries with advisors and negative API checks. If a transaction fails, stop; do not disable RLS or revert to public SELECT to get the site working.
4. Revalidate the exact private CSV and import only approved directory metadata in one atomic call after explicit import approval. Use import-students.py dry-run first; production additionally requires --apply --project-ref qwfofzydcypusgylukdr --allow-production. The flag is a guard, not owner permission. Never bulk pre-bind emails; do not run the retired provisioning script. Inspect private before/after claim/status baselines to confirm existing verified identities were untouched.
5. Configure production-only broker secret and approved custom SMTP/template/OTP/provider throttles in secure dashboards. Do not reuse test secrets, fixture users, test widget keys or passwords. Keep production sending off until authorization, imports and delivery settings are verified. Disable public Auth sign-up; retain staff password access and approved URLs.
6. Build the approved frontend with production configuration behind protection without assigning public domains. Example approved CLI flow: vercel build --prod; vercel deploy --prebuilt --prod --skip-domain. Authenticate/scoped-link securely first, never print credentials. Require private protected acceptance of that exact production build; do not create share/bypass links unless separately approved.
7. Verify native staff/admin access, authorized owner student flow and original notes/files/contact/search before approved domain promotion. Preserve Preview protection; never infer permission to alter deployment protection from this checklist.
8. Promote only after explicit release authorization and satisfactory gates. Verify anonymous educational denial, public support/privacy access, production-only API origins, no-store headers, media authorization/expiry and roster/record preservation.
9. Monitor redacted delivery failures, provider quota/Auth errors, reader denials, function errors and DB resource growth. Keep credentials, OTPs, recipients and message text out of logs. No paid upgrade is implicit.

## 5. Rollback and abort triggers

Read ROLLBACK.md. Any failed identity binding, public draft/original access, role escalation, exposed secret, lost data, or unresolved critical/high vulnerability blocks release. Required missing hosted acceptance remains a release blocker until resolved or explicitly assessed; do not relabel it passed. Do not start future-version work during this release.
