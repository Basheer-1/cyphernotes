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
- Production build with Cache Components enabled: passed (repeat final build after formatting underway).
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
