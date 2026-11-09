# Student-only access — feature implementation, not deployed

9 November 2026, Asia/Karachi. Branch: `feature/student-email-otp`.
Base production commit: `3ae1ec027f81b14b107e786dee95e1b9d7ec0ac5`.

**Production was inspected read-only. No student migration, Auth change, email enablement, directory import, Edge deployment, Vercel setting change or production release is authorized by this handoff.** The existing public beta remains as it was. A feature branch by itself does not change live database/Edge authorization.

## Start here

1. [Identity enrollment and import](ENROLLMENT.md).
2. [OTP and email configuration](EMAIL.md).
3. [Architecture and access controls](SECURITY.md).
4. [Deployment, acceptance and rollback](DEPLOYMENT.md).
5. [Test report and remaining gaps](TEST-REPORT.md).
6. Synthetic-only [CSV template](../../templates/students-template.csv).

## Current blockers

The supplied CSV has 4,945 rows and headers `student_id,field_code,student_name`. It contains **no registered-email column/associations**. Local validation additionally rejects row1889 for a missing/invalid-length name. No records were imported, corrected, invented or uploaded to GitHub. The roster and its contents remain outside the repository. `field_code` is not silently interpreted as a verified email, department or program.

An ID/name roster establishes an approved-directory entry, not that the person typing an ID is its owner. OTP proves control of the addressed mailbox; student identity relies on an **independently authorized ID↔email association**. Never let a visitor supply the email to associate with a Student ID. The public form has no email-linking feature.

Supabase's default SMTP is unsuitable for this rollout (team recipients only, 2 emails/hour). Its June2026 Free-tier change also restricts template customization on new projects without custom SMTP. A custom SMTP service, authorized sender/domain, provider quota and real delivery acceptance must be reviewed before enabling sending. No paid service or provider account was created. The code's send gates remain off by default.

## Owner workflow after separate approval

Students open `/verify`, enter an approved Student ID, and receive the same generic message whether eligible or not. A six-digit OTP goes only to the privately registered mailbox. They enter the code in the same browser. A valid code and directory match create a revocable seven-day reader grant and HttpOnly Supabase session cookies. The homepage greets them by the current protected directory name. Sign out or Sign out all devices revokes reader grants; staff administration remains separate.

Public support routes: `/verify`, `/login`, `/about`, `/contact`, `/privacy`, `/disclaimer` and static design assets. Contact keeps its existing Turnstile protection and admin-only Inbox. All educational root/browse/listing/search/note/media paths require current authorized reader or staff access.

## Files to review

| Path | Responsibility |
|---|---|
| `src/app/verify/` | Student ID, OTP/retry UI and server actions; no arbitrary email input |
| `src/app/(education)/` | Existing homepage/browse/viewer paths under a request-authorized route group |
| `src/lib/students/` | Verified reader resolution and request-scoped caching |
| `src/proxy.ts` | Cookie refresh, early educational route/API denial and private response headers |
| `src/lib/browse/data.ts`, `src/lib/media/access.ts` | Authenticated educational reads and protected signing calls |
| `supabase/functions/student-auth/` | Shared-secret broker, native Auth OTP verification and grant completion |
| `supabase/functions/note-media/` | Independent student/staff check before60second page signing |
| `supabase/migrations/20261109041920_student_access.sql` | Private directory/identity/session/challenge state, service-only routines and restricted read policies |
| `scripts/import-students.py`, `scripts/provision-student-auth.py` | Trusted-operator validation/import/provisioning, dry-run by default |
| `supabase/tests/students.sql`, `tests/students.test.mjs` | Final-policy SQL and broker/reader/import tests |
| `scripts/test-auth-routes.mjs` | Actual Next Server Action/cookie/greeting/logout integration with isolated services |
