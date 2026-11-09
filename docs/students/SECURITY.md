# Self-registration security architecture

## Assurance boundary

Email OTP proves mailbox control only. It does not prove university enrollment or Student ID ownership. The owner intentionally accepts first successful email verification for an unclaimed approved ID. Someone knowing another person's unclaimed ID can claim it. Rate limits, private data and transactional binding do not eliminate this risk. Admin disputes/recovery require independent review; no stronger identity-assurance claim is made.

## Reused request/data flow

The earlier feature's Next Server Actions, request-time Suspense/connection boundaries, HttpOnly/Secure production cookies, seven-day reader grants, RLS, media authorization, staff separation, greeting and revocation are retained. `/verify` now accepts a first-time email. It never exposes an eligibility/claimed-mode lookup or registered mailbox to anonymous clients. Returning/recovery destinations are chosen on the backend regardless of submitted email. No student name field exists.

The shared-secret Edge broker calls service-only `begin_student_claim`, then schedules the same background delivery path for every ID. Eligible targets are read through `student_claim_delivery`; unknown/suspended/rate-limited/duplicate/staff destinations receive no mail. The broker may create/reuse a pending Auth user with no password/invite. Its administrative confirmed-email flag is not used as ownership proof; directory verified_email/email_verified_at remain null. A fresh native six-digit OTP is still mandatory. No public Auth sign-up change is needed (`shouldCreateUser:false`). Native Auth sessions without a reader grant cannot read educational data.

A successful native verifyOtp/getUser is passed to the service-only completion RPC. It locks directory before challenge (same order as admin changes), rechecks generation, attempts/age/consumption, current account status, recovery/returning target, native user email and live native Auth session. Unique email, Auth-user and student-identity constraints prevent duplicate claims. Identity, canonical email/timestamp, active status, seven-day grant and consumed challenge commit together. Conflicts roll back the whole call. Returning login cannot overwrite a binding. A stale competing first-claim generation loses; an admin change invalidates pending codes. Already delivered OTPs cannot activate a reset/suspended record.

## Schema changes

Reviewed migration `20261109050359_student_self_registration.sql` extends the earlier migration rather than rewriting its history:

- Adds `field_code`, `verified_email`, `email_verified_at`, `account_status`, `claim_generation`, and a private admin-selected `recovery_email` to approved_students.
- Canonical active records require verified email/time and Auth user. Existing genuinely verified test identities may migrate; merely pre-enrolled emails are not relabelled OTP-verified. Legacy registered_email/authorization_ref columns remain for preservation but are no longer authorization sources.
- Adds generation to challenges; revokes unfinished old challenges during transition.
- Adds private/RLS-protected recovery requests and administrator audit events; no anonymous/student/contributor table grants.
- Retires the earlier bulk provisioning/binding APIs, including service-role execution. The roster import API can only upsert directory metadata; nonempty email injection is rejected.
- Adds privileged delivery/claim/recovery routines with PUBLIC/anon/authenticated EXECUTE revoked, service_role only. Admin routines grant authenticated execution but independently check current `private.is_admin()`; Next actions repeat authorization. All definers have empty search_path and qualified objects.

`private.is_student()` checks current directory active/status/email, verified identity, bound Auth ID/email, non-banned Auth user, unrevoked/unexpired application grant, live auth.sessions/session_id and provider not_after. User-editable metadata is never trusted. Anonymous educational SELECT/search/media capabilities remain revoked by the previous access migration. No original-PDF Storage or staff upload/publishing policy is broadened.

## Administration and recovery

Status lookup is exact-ID POST, avoiding generated ID query strings in normal access logs. No public directory browser is added. Admin reset revokes old sessions/codes, removes only the student binding and keeps the ID suspended. It does not delete Auth users, notes, accounts or files. Reviewed recovery locks future OTPs to an admin-selected destination; only a successful OTP restores a canonical binding. Generation checks reject stale admin forms. Read ADMIN-RECOVERY.md before any dispute action. Request contact email is unverified and cannot automatically authorize recovery.

## Limits and residual risks

Native OTPs/challenges expire after5minutes and are single-use; attempts/resends and ID/email/hour/day budgets are database-enforced. No OTPs or credentials are stored/logged by this code. Counter digests/private rows are not anonymous if an operator has privileged data. Delivery is best-effort, not a durable queue. Shared budgets may be exhausted. Pending unbound Auth users and reviewed recovery/audit records require private retention/quota review; never delete staff or bound users automatically. Native public Auth APIs also require provider-level throttles. Cookie/header protections do not defeat XSS; existing inline CSP/basic PDF malware-check limitations remain.

Signed pages can remain usable until their60second expiry after revocation; already rendered pixels/screenshots cannot be recalled. Concurrency tests use a serialized PGlite engine; multi-process Postgres/PostgREST contention, real delivery and visual/mobile accessibility need isolated hosted acceptance before activation. No destructive production tests or new public deployment are authorized by this handoff.
