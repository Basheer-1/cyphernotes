# Student self-registration — feature branch, not deployed

9 November 2026. Continues `feature/student-email-otp` from `ef84c46dcf70ac1aa26f096286972bdc4ecef888`; does not rebuild the earlier access/session system. Production main, Auth, database policies, email settings and deployment remain unchanged. No real roster was imported and no real OTP was sent.

## Identity assurance — explicitly accepted limitation

**Email OTP verifies mailbox ownership, not Student ID ownership. A person who knows another person's unclaimed approved Student ID can claim it with an email they control. This system does NOT prevent that.** First successful verification wins under the owner's honest-use assumption. The student name always comes from the approved directory, never the form or Auth metadata. Disputed claims require independent administrator review, not knowledge of an ID/name alone.

## Flow

The public `/verify` form asks for Student ID and offers an email for first-time registration. It shows the same options for every ID rather than revealing whether an ID exists/is claimed. Returning students can leave email blank. On Send, the backend checks the private directory. An eligible unclaimed ID gets a pending email challenge; a claimed ID always uses its verified email, ignoring any alternate submission. Admin-assisted recovery always uses the admin-selected destination. All receive the same generic response.

A six-digit native Supabase OTP verifies the mailbox. A row-locked, transactional completion binds ID, verified_email, email_verified_at and Auth user; creates the verified identity and seven-day session grant; and marks account_status active. Nothing is permanently bound before OTP. Two competing completions cannot overwrite each other. An email/Auth user cannot claim multiple IDs. Existing claims cannot be overwritten by normal registration or CSV import.

The existing HttpOnly sessions, private educational routes/RLS, authenticated media signer, staff role separation, greeting, logout/all-device revocation, PDF processing, watermarks, search, Contact and theme are retained. About, Contact, Privacy, Disclaimer, `/verify` and `/recover` remain public.

## Handoff

- [Current hosted acceptance report](HOSTED-ACCEPTANCE-REPORT.md) — passed evidence and release-blocking prerequisites.

- [Production checklist](PRODUCTION-CHECKLIST.md) and [rollback plan](ROLLBACK.md) — prepared only; no production authorization.

- [Hosted staging acceptance](STAGING-ACCEPTANCE.md) — protected deployment, native SQL checks and remaining private configuration.

- [Staging setup](STAGING-SETUP.md) — isolated project and applied schema verification.

- [Activation checkpoint](ACTIVATION-STATUS.md) — current setup blockers and safe next steps.

- [Import report](IMPORT-REPORT.md) — 4,944 valid rows after explicitly excluding CSV row1889; no real data committed.
- [CSV tools](ENROLLMENT.md) — private dry-run/import and repeatable upsert, no email pre-binding.
- [Architecture/security](SECURITY.md).
- [Admin recovery](ADMIN-RECOVERY.md).
- [SMTP setup and capacity](EMAIL.md).
- [Test report](TEST-REPORT.md).
- [Deployment/rollback](DEPLOYMENT.md).
- [Synthetic CSV template](../../templates/students-template.csv).

Source additions: `src/app/admin/students/` (status/recovery controls), `src/app/recover/`, updated `src/app/verify/` and `supabase/functions/student-auth/`; migration `20261109050359_student_self_registration.sql`; final SQL suite `supabase/tests/student-self-registration.sql`. Existing route guards, private tables and session reader resolver are extended rather than replaced.
