# Student self-registration — verification report

Current external acceptance and release blockers are tracked in [HOSTED-ACCEPTANCE-REPORT.md](HOSTED-ACCEPTANCE-REPORT.md). This earlier local/fixture report keeps its original execution scope; do not treat its historical external gaps as the latest hosted status.

Date: 9 November 2026. Scope: existing `feature/student-email-otp` branch; local Next production/development servers, synthetic Auth/mail/REST fixtures and isolated PGlite. No real directory import, external email, production migration, production Auth change or deployment was performed.

## Passed

| Check | Evidence and scope |
|---|---|
| ESLint, application and Edge TypeScript | `npm run lint`, `npm run typecheck`, `npm run typecheck:edge` passed. No checks disabled. |
| Production build | `npm run build` passed, 22 generated routes; Cache Components retained. Admin student page uses request-time authorization and Suspense. |
| Student unit tests | `npm run test:students`: 9 passed. String IDs/leading zeroes, candidate email normalization, generic responses, pending Auth provisioning without directory binding, provider-fixture success/wrong/expired/replay, denied grants, approval/broker gates, directory-derived greeting and CSV rejection. |
| Migrations and final RLS | `npm run test:students:db` passed all 14 migrations in PGlite. Historical pre-associated policy tested before the new migration; final SQL tests cover self-registration afterwards. |
| Atomic claim and returning login | SQL verifies no canonical email before completion; authenticated email/user/session match; first verified binding; stale challenge denial; returning alternate email ignored; duplicate ID/email and staff-email refusal; unknown IDs; replay and rollback on conflict. |
| Competing claims | Two completion promises produce exactly one winner. Directory row locks, generation checks and unique constraints are exercised. PGlite serializes execution: this is not multi-process PostgreSQL contention/load testing. |
| Suspension, recovery and role separation | SQL covers admin-only status/controls, stale generation refusal, grant/code revocation, reset staying suspended, reviewed target override, no automatic verification, fresh OTP recovery, audit, student/contributor/admin boundaries. |
| Roster safety | Metadata-only repeat import preserves claims/status; email injection refused. Actual uploaded CSV dry-run: 4,945 input rows, explicit physical-row 1889 exclusion, 4,944 valid records, no remaining duplicate IDs or invalid names, zero email associations. No rows imported. |
| Production HTTP access checks | `npm run test:auth:http` passed anonymous/forged-cookie denial for staff/admin including `/admin/students`, educational root/browse/search/listings/viewer and media API. Private/no-store checked; About, Contact, Privacy, Disclaimer, Verify and Recover remain accessible. |
| Actual Next Server Actions with fixtures | `npm run test:auth:routes` passed staff login/logout and five authenticated routes, contributor/admin and draft ownership denial; admin exact-ID POST status/action; public generic recovery request; student send/wrong-code/retry/success, HttpOnly session/challenge cookies, directory greeting, repeat visit and logout/revocation. Upstream Auth/mail/RPC are isolated fixtures. |
| Blocking-route regression | Build and development-route logs contain no detected blocking-route/unstable-Date.now errors. HTTP tests do not certify browser hydration or visual accessibility. |
| Existing SQL regression | `npm run test:security`: historical 12-migration baseline and RLS/search/Contact/production/attribution suites passed; student migrations intentionally tested separately. |
| Existing unit/conversion regression | Auth 8, notes 5, browse 5, media 2, Contact 3, production protections 3 and actual fixture PDF.js-to-WebP conversion 1 passed. |
| Secrets and dependencies | `npm run audit:secrets` passed known privileged-key patterns in source/current bundle/index. `npm audit --audit-level=moderate` reported zero vulnerabilities. Scanning cannot prove absence of every possible secret or future advisory. |
| Launch guard | `npm run test:launch` passed default-closed configuration. Production launch/protection settings were not changed. |

No unresolved failing automated check remains in this scope. No real personal data was used in fixtures or printed in test output.

## Failed

None in the completed automated scope. External and manual checks below were not performed and are not claimed as passes.

## Not Verified / activation prerequisites

| Check | Gap and required follow-up |
|---|---|
| Real SMTP, six-digit delivery, native expiry/single use | No approved SMTP account/sender/domain configured. Sending remains disabled. Configure an isolated project, verify provider settings/quotas and use dedicated dummy mailboxes. |
| Full Supabase stack and hosted advisors | No local Docker/Postgres service available. PGlite uses minimal synthetic Auth/Storage schemas. Apply reviewed migrations to separate Supabase, run advisors and native GoTrue/PostgREST acceptance. |
| Distributed concurrency/failure recovery | Need separate native database connections, simultaneous OTP completion, service restart/network failure and delivery/provisioning fault acceptance. Serialized engine tests alone cannot certify contention. |
| Hosted signed page expiry and end-to-end PDF lifecycle | SQL/RLS, TTL policy, media and conversion regressions passed. Actual student-session signed URL expiry, upload/render/publish/read and revocation must be tested on isolated hosted resources. |
| Real Contact/Turnstile and email inbox | Existing regression tests passed; no real submission/provider interaction repeated against production. Test isolated valid/invalid/expired Turnstile and admin inbox. |
| Browser hydration, mobile, keyboard/screen reader and visual themes | Not visually verified this change. Local HTTP access works; cloud browser access to local server was unavailable. No public bypass link or deployment was created. Manual protected staging/device testing remains required. |
| Provider throughput | Brevo Free recommendation 300/day, app cap 200/day; at least 25 days for 4,944 first sends without retries. Sender/DNS, native Auth throttles, delivery quality and real quota need owner-controlled setup. |
| Independent security review | No penetration-test certification or destructive production testing. Independent isolated review is recommended before activation. |

## Accepted design limitation and residual risks

Email OTP verifies control of a mailbox, **not ownership of a Student ID**. Someone knowing another person's unclaimed approved ID can claim it. This is the requested honest-use model; uniqueness and throttles do not solve that identity-assurance gap. Production activation requires explicit owner acceptance. Admin disputes require independent authorization, not merely a new contact email or knowledge of an ID.

Global rate budgets can be exhausted; native public Supabase Auth endpoints require independent throttles. Pending unbound Auth users may remain after failed/abandoned sends. Background dispatch is best-effort, not a durable queue. Recovery/audit retention and quota growth require private operational review. Issued page URLs remain usable until approximately 60-second expiry; screenshots/rendered pixels cannot be recalled. Existing inline-CSP and basic PDF-validation limitations remain for independent review.

## Production preservation and approval boundary

Read-only GitHub check confirmed main remains `3ae1ec027f81b14b107e786dee95e1b9d7ec0ac5`; source changes are confined to the feature branch. Production database, notes, files, accounts, SMTP, launch state, protection and deployment settings were not modified. Earlier read-only platform inspection found the existing production deployment READY and student migrations absent from production history; no production write tools were used. Feature-branch Git integration may create its usual protected Preview, without activating mail or importing data.

See [DEPLOYMENT.md](DEPLOYMENT.md) and [EMAIL.md](EMAIL.md). Approval is still required for the exact release/identity limitation, isolated SMTP/email activation and private roster import, followed by separate production authorization after staging acceptance. The existing public beta is not yet a live student-only site.
