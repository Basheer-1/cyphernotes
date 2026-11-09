# Student access and lecturer browsing update — 9 November 2026

## Changes

The verification page starts with Student ID only. The “First time here? Register your email” disclosure mounts its email input only when expanded. Existing OTP send/verify actions, cooldowns, single-use codes and returning-email binding are unchanged. Privacy explains that mailbox verification does not independently prove Student ID ownership; disputes still require administrator review.

Light is the default for new visitors. The synchronous head script applies an existing `cypher-theme` preference before hydration. Dark mode remains available. Storage failures retain light without breaking theme switching.

The request-time site layout resolves the live reader before mounting navigation, building artwork or footer. Guests receive an isolated glow backdrop for public support, recovery, privacy, disclaimer, About and staff sign-in. Educational routes still enforce the reader gate. Authenticated readers retain the normal website shell.

Students get a top-right initials button, a read-only profile, theme toggle and logout controls. The profile closes on outside pointer interaction, Escape or focus leaving it. The current-user-only `current_student_profile()` RPC takes no target identifier, requires the live student grant and approved identity binding, and exposes no anonymous directory endpoint. Profile data is resolved per request, never in a shared cache.

Lecturer browsing and the lecturer filter combine with department, semester, subject, text search, ordering and pagination. Lecturer names are weighted in the existing English PostgreSQL full-text index. Staff can assign up to five lecturers per note. Blank assignment inherits subject catalogue lecturers. Existing legacy note lecturer labels remain untouched; existing notes continue inheriting the catalogue until explicitly edited. Subject catalogue changes refresh inherited search without changing editorial timestamps. Existing shared note cards and viewer attribution display the effective lecturer names.

## Database and release order

Apply `supabase/migrations/20261109155701_final_ui_improvements.sql` before releasing the new frontend. It adds `assigned_lecturer_names`, a lecturer directory RPC and own-profile RPC, refreshes derived search vectors, and keeps the seven-argument browse RPC alongside its new eight-argument version. Existing note RLS, staff permissions, student grants, private buckets and signed-media controls remain in force. No real roster reimport or Auth/SMTP/Edge-secret changes are needed.

The migration was first applied to the separate student staging project. Hosted staging read-only checks confirmed anonymous execution denied and the staff reader path working. Local synthetic SQL fixtures cover own-profile privacy, revocation, assignment writes, combined filters, lecturer FTS, catalogue refresh, timestamps and backward compatibility. The migration does not remove records or change identity associations.

Before production application, record aggregate content hashes excluding the derived search vector/new default column; compare after application. Inspect counts and private bucket flags. Stage a production-environment build without assigning the public domain, verify, then promote that exact build. Preview protection must remain enabled.

## Validation

- ESLint, application TypeScript and Edge TypeScript checks: passed.
- Production build with Cache Components enabled: passed, including the final formatted source.
- Notes, browse, authentication, student flow, Contact, media and production protection unit suites: passed.
- Historical database regression suite and final student/migration SQL suite: passed.
- Real Next.js HTTP/Server Action harness: passed staff/admin/contributor guards, ownership, student OTP/session/logout and blocking-route checks with isolated upstream fixtures. This is not a real email delivery test.
- Secret scan: passed known privileged-key patterns in source/index/static bundle; not a mathematical guarantee of no secrets.
- Local Playwright browser launch: blocked by Chromium SIGSEGV before tests ran. Do not claim mobile, focus interactions, hydration or Lighthouse passed from that attempt. Hosted browser checks and final release results are recorded separately.

## Operation and review

Admins manage catalogue lecturer names as before. Contributors/admins can enter semicolon-separated note-specific names in note details; leave blank to inherit. Only admins publish. Students cannot write note attribution. Lecturer directory/search remain reader-authorized; unauthenticated support remains public.

For independent review, verify collapsed email behavior, successful returning/first-time OTP, saved dark preference across reload, support layouts signed in/out, all profile close paths, mobile overflow, lecturer combined filters and assigned/inherited viewer credits. Do not use real student data in fixtures, logs or screenshots.

## Rollback

Promote the preceding production deployment if the frontend regresses. The old seven-argument browse RPC and existing columns remain compatible; leave the additive migration installed. Do not drop the assignment column because staff may have entered new data. Do not revert to older anonymous note policies or disable the student gate. Resolve database issues with a reviewed forward migration. The owner retains the prior database/Storage backup; this update does not claim a new full backup or restore rehearsal. Identity, roster and file deletion is never part of rollback.


## Production release result

- Live site: https://cyphernotes.vercel.app (anonymous homepage redirects to `/verify`).
- Application commit: `60f3779465078a7d106bcc8a3d1eec9a658b0ed3`.
- Promoted deployment: `dpl_GTph9WeLWe2v8jfYyQVarTuuNSje`, built with production environment settings and READY before promotion.
- The same tested build was promoted; no rebuild or environment-key changes were involved. Preview/unique deployment Vercel Authentication remains enabled (`all_except_custom_domains`).
- Both staging and production migrations completed successfully. Production aggregate hashes before/after match for notes (excluding derived index/new default column), subjects, approved students, verified identities, staff memberships, Storage records and Contact messages. Auth user count remained five; private bucket flags remained true. Current baseline at migration: 4,944 approved students, 3 student identities, 2 staff memberships, 7 notes, 138 Storage objects and 0 Contact messages. These are the observed current values, not counts copied from an older report.
- Hosted SQL assertions confirmed the own-profile result matches the current approved student binding without returning personal data to reports. Staff browse returned 7 published notes and 5 lecturer options; anonymous profile, lecturer directory and new browse execution were denied.
- Hosted Chrome verified the deployed public initial screen, registration email expansion/collapse and isolated Recovery. The same candidate build's Privacy card was visually inspected as isolated, scrollable and light, without navigation/footer/building art.
- Production dependency audit (`npm audit --omit=dev`) reported zero vulnerabilities. All available automated checks listed above completed successfully. PDF.js conversion fixture also passed.

### Verification limits and advisory review

There is no claim of a new real OTP delivery, authenticated student profile pointer/keyboard interaction, mobile-device audit, lecturer editor browser submission or full hosted PDF workflow in this UI-only update. The unchanged OTP/media controls retain isolated regression coverage; current-request profile access was verified in production SQL and rendering/logout in the real Next.js HTTP harness. Local Chromium crashed before browser tests could run; physical mobile and Lighthouse remain unverified for this release.

Supabase advisories contain intentional default-deny private tables (INFO), guarded authenticated SECURITY DEFINER routines (WARN; new profile is current-user-only), and existing leaked-password protection disabled (WARN). No paid-plan upgrade was enabled. Review references: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy ; https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable ; https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection . No new critical/high security issue was identified by the performed checks; this is not an independent penetration-test certification.


The final live HTTP/API smoke completed all 13 checks successfully. See `reports/final-ui-hosted.json` for exact statuses. It performs negative access/CAPTCHA checks only and creates no contact message or student account.

### Hosted HTTP interpretation

Authenticated routes use Next.js streamed redirects: `/admin` or `/staff` can return HTTP 200 containing the framework's redirect to `/login` after the loading shell streams. This does not grant access. The live check validates the redirect target and absence of private dashboard data, rather than treating every streamed 200 as an authorization failure.
