# Milestone status — 8 November 2026

## Milestone 2: design-system verification

The supplied archive contains semantic Tailwind v4 color/font tokens, dark and
light palettes, guarded theme persistence, glass surfaces with solid fallbacks,
responsive navigation, keyboard Escape/outside-click handling, focus outlines,
a skip link, reduced-motion/transparency support, and shared footer/configuration.
The existing visual code was preserved without changes.

Verified: clean dependency installation, ESLint, TypeScript and optimized Next.js
16.4.5 production build. Production dependency audit reported zero vulnerabilities.
Only `/` and Next.js's not-found route exist. Browse, About, Contact and legal
links target future pages; this is a design foundation, not a finished public site.
No prior milestone acceptance checklist was included. Browser visual checks,
keyboard interaction checks, theme persistence/reload and hydration-console checks
remain manual acceptance items. Therefore code/build verification passes, but full
visual acceptance cannot be certified from these checks alone.

## Milestone 3: hosted database foundation applied

Preparation was approved, then creation of the free development project in the
selected organization was approved. The migrations are applied to CypherNotes
Development in Singapore. Hosted SQL security regressions pass; the security
advisor has zero findings. Overlapping read policies were consolidated with no
access-model change. Local lint, TypeScript, security tests and build pass.

See HOSTED-VALIDATION.md for exact project/migration versions, HTTP checks and
remaining Auth/Storage integration acceptance work. Public signup has since been disabled and saved. Staff accounts
and real staff-session Storage transfers remain pending. No next-milestone UI,
login or viewer work was started. The original design is unchanged.

Stop here and wait for approval before starting the next milestone.

## Milestone 4: staff auth implementation ready, live acceptance pending

Continuation was approved. Added server-side Supabase Auth, a password login
page, protected contributor/admin workspace shells, session refresh and sign-out.
The public design is unchanged. No database migrations or staff accounts were
added. Lint, TypeScript, auth unit tests, RLS tests, build and anonymous/forged-cookie
production HTTP checks pass. See AUTH.md for architecture and exact test limits.

The first administrator identity is required before real-account acceptance
testing. The current scope uses operator-provisioned password accounts; invite
acceptance and self-service password recovery are not implemented. Do not send
unrequested invitations. Stop at this milestone before adding uploads or
publishing.

### Milestone 4 account setup update

The first administrator account is now provisioned and confirmed. Its admin
membership was verified against the Auth identity. User password sign-in and
sign-out acceptance checks remain pending in the running app; no further
milestone work has begun.

## Milestone 4 acceptance update

The user reported successful administrator login, sign-out and final access
checks, then approved continuation. This is user-reported browser acceptance,
not a claim that the developer accessed their password/session.

## Milestone 5: catalogue and private drafts ready for review

Implemented admin catalogue CRUD, staff note lists, private draft metadata and
direct-to-Supabase PDF upload/removal/deletion. Publishing remains unavailable.
Applied the atomic draft RPC and repaired a duplicate local migration. Automated
checks pass; see NOTES.md for the exact evidence and remaining authenticated
upload/browser acceptance checklist. The existing design and free-tier stack
are preserved. Stop here before beginning another milestone.

## Milestone 5 scope completion

The user reported the real draft/PDF upload passed and explicitly requested the
remaining original Milestone 5 media/viewer requirements. Browser PDF.js → WebP,
separate private buckets, sealed immutable renders, admin-controlled publishing,
60-second page URLs, lazy canvas reader and copying/print deterrents are now
implemented. See VIEWER.md for tests, free-tier review and browser acceptance;
DIAGNOSTICS.md records the reproduced cache error and the limitation of an
unexpanded “3 Issues” report. Milestone 6 has NOT started. Stop for approval.

## Milestone 5 acceptance and Milestone 6 continuation

The user reported Milestone 5 tested and passed, then explicitly approved
continuation. This is user-reported acceptance. Milestone 6 adds the public home,
search, combined catalogue filters, paginated published-note cards and working
semester/department/subject directory routes. The existing secure reader and
publishing controls are unchanged. The seventh migration adds an invoker-only,
RLS-enforced public metadata query; local and hosted versions match.

See BROWSE.md for architecture, verification evidence, limits and acceptance
steps. The live note was a draft during verification, so live public results were
empty; no content was automatically published. Stop after this milestone and
wait for approval before any subsequent milestone.

### Milestone 6 review corrections

Addressed the requested shared card metadata placement and five authenticated
blocking-route reports. The shared Supabase server factory now waits for a real
request before session/clock-dependent work, under the existing page Suspense
boundaries. Verified authenticated dev HTTP and Chromium flows using isolated
upstream fixtures, plus production build/HTTP and security regressions. See
DIAGNOSTICS.md for the dependency trace, exact tests and their limits.
Milestone 6 still awaits user approval; Milestone 7 has not started.

## Milestone 7: full-text search ready for review

The user explicitly approved continuing after the Milestone 6 fixes. Restored
original plan boundaries: Milestone 7 search, Milestone 8 Contact/static pages,
Milestone 9 deployment. Milestone 6's substring search has been upgraded to native
weighted PostgreSQL full-text search with a published-only GIN index, relevant
ranking, phrase/OR/exclusion syntax, existing catalogue filters and draft-editable
tags. The existing design, request-time auth boundary, publishing and viewer
security are preserved. See SEARCH.md for architecture, validation, free-tier
review and acceptance steps. Stop here; Milestone 8 has not started.

## Milestone 8: Contact and static pages ready for review

The user reported Milestone 7 testing done and explicitly asked to continue.
Implemented the agreed private contact submission, spam controls and admin inbox,
plus About, Disclaimer and Privacy. Public email remains undecided and no admin
login address is published. The ninth migration adds scoped message/counter
storage and the write-only public submission capability; existing note/Storage
security and design remain. See CONTACT.md for implementation, verification,
limits and acceptance. Stop here; Milestone 9 deployment has not started.

## Milestone 9: Development Complete — Pending Independent Security Review

Owner authorized development handoff without optional inaccessible hosted audits.
Current v1 source, security hardening, private GitHub, protected Vercel build,
complete documentation, reproducible tests and verified ZIP are delivered.
Real protected Contact/Turnstile/Admin Inbox acceptance passed after configuration
correction. Local and hosted security evidence is itemized in TEST-REPORT.md.

Protected-target Lighthouse, real-widget assistive-technology checks, cross-browser
acceptance and independent penetration testing are Not Verified and explicitly
assigned to the developer reviewer. No certification or public launch is claimed.
Production and Preview project launch variables remain false; Vercel protection
is enabled. Existing immutable private review deployments retain their recorded
test environment behind Vercel Authentication. No bearer link is created.

Stop at this development handoff. No paid access, Buy Me a Chai, access keys or
other future-version work was implemented. Public launch needs separate approval.
