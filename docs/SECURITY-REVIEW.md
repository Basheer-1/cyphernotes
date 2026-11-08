# Independent code review and penetration-test plan

Status: Development Complete — Pending Independent Security Review.
Testing authorization is for this project's owner-approved scope. This document
is not permission to attack Cloudflare, Vercel, Supabase or other tenants, perform
load/DoS testing, delete existing records, reset databases or publish the website.
Use isolated test fixtures/accounts/objects, preserve owner data and agree hosted
test limits with the owner. No bearer links or secret credentials are supplied.

## Preparation

- Verify the delivered commit and lockfile; run all TEST-REPORT.md commands.
- Work from a private clone and an isolated Supabase project where possible.
- Create distinct admin, contributor-A, contributor-B and nonstaff test identities
  only with operator authorization. Visitors do not need an Auth account.
- Record project/host/commit and use disposable draft/media/contact records.
- Keep service credentials exclusively in trusted Edge/provider environments.
- Review ten migrations and actual hosted grants/policies, not only app guards.
- Preserve launch gates and Vercel Authentication. Use normal authorized sessions;
  do not remove protection or broaden Trusted Sources without explicit approval.

## Practical test matrix

| Area | Cases | Expected outcome |
| --- | --- | --- |
|Authentication|Anonymous/forged/expired cookies, logout, disabled/nonstaff user|Protected pages/actions deny; no private cache or content leak|
|Authorization|A reads/edits/deletes/converts B's UUIDs; contributor calls admin actions|Denied by app and database/Edge independently|
|Role escalation|Editable metadata roles, direct staff_members writes, revoked role with old session|No escalation; current membership controls sensitive operations|
|RLS/Data API|Direct anon/auth REST and RPC calls, invoker views, private schema grants|Drafts/files/inbox/counters not readable; only intended published metadata exposed|
|Storage|Public original URL, object listing, cross-owner upload/delete/upsert, path injection|Originals/pages private; exact-path capabilities; no arbitrary overwrite|
|Uploads|Non-PDF, oversized/truncated/polyglot PDF, interrupted/replayed/late upload|Bounded validation and safe failure; document limits of basic format checks|
|Conversion|60-page/size/dimension limits, forged WebP metadata, original-hash changes|Server revalidates; incomplete/changed render cannot publish|
|Publishing|Contributor publish, stale render ID, concurrent reset/finalize/publish|Admin-only exact reviewed ready render; no identity reassignment|
|Viewer|Draft UUID enumeration, invalid page/operation/path/TTL, signed URL expiry|No draft/original disclosure; fixed short TTL; range limits enforced|
|Unpublish|Fresh signing after unpublish; already issued URL|New signing denied; existing capability expires normally|
|Contact|Invalid/replayed/expired token, wrong action/host, mismatched/rotated keys, provider timeout|Fails closed; safe diagnostics; no message insert before verification|
|Contact retries|Rejected first send, repeated same error, theme change/expiry during typing|Values retained; current token cleared/refreshed; safe retry|
|Inbox|Anonymous/contributor read/update/delete, body edit/direct insert|Denied; admins can only intended read-state/delete operations|
|Rate limits|Email normalization, fixed-hour boundary, concurrent calls, counter retention|Transactional caps; deletion does not reset accepted-message counts|
|Input/XSS|HTML/script/Unicode/control/oversize fields, forged topics/tags/sort/query|Escaped text and bounded validation; no reflected/stored execution|
|Search|Draft-only unique tokens, filters, stemming/phrase/OR/exclusion, ranking|Published-only data; safe RPC inputs and predictable query behavior|
|Cache/headers|Two-user sessions, PPR/Suspense, CDN/HTTP caching, iframe embedding|Private no-store; no shared sessions; security headers present|
|Resource abuse|Review code budgets/body caps; approved small concurrency only|Bounded operations; no unapproved flood/DoS or quota exhaustion|
|Supply chain|Lockfile/audit/actions SHAs/PDF.js worker alignment, source/client bundle/history scan|No privileged secrets; assessed dependencies; reviewed CI permissions|
|Accessibility|Keyboard/visible focus, labels/errors/status, zoom/reflow, both themes, real widget, AT|Usable complete flow; remediate actual WCAG AA failures|
|Performance|Authenticated hosted mobile Lighthouse Home/Browse/About/Contact, focus Contact to load widget|Record repeatable real-target scores; 90+ is target, not assurance|
|Recovery|Failed upload/reset/delete, rollback with new SQL, DB/Storage backup restore in isolation|No data loss or weakened access; documented recovery path|

## Known risks and limits to assess

| Severity | Item | Recommended action |
| --- | --- | --- |
|Medium|Home Lighthouse variability: one fresh sample 73 despite earlier 97; other pages 95–98|Inspect retained repeat samples/main-thread tasks and verify target on controlled hardware/hosted target; do not claim consistent 90+|
|Medium|Independent penetration testing and real-target accessibility/performance not completed|Complete this matrix before approving public production; do not infer certification from local tests|
|Medium|Supabase leaked-password protection warning retained on Free|Strong unique staff passwords, restricted provisioning and Auth monitoring; evaluate provider options with owner; no paid upgrade authorized|
|Medium|Baseline CSP allows inline Next scripts/styles|Review XSS surfaces and cached-shell constraints; evaluate a supported stricter CSP without breaking PPR or caching private data|
|Medium|Global/per-note reader budgets and global contact cap can block legitimate users under abuse|Monitor invocation/egress use; assess a privacy-conscious fairer limiter before broad traffic; do not add paid infrastructure without approval|
|Medium|PDF checks are basic; no malware scanning or full proof of rendered content|Restrict contributors and review every published page; test parser/resource abuse in isolation|
|Low|Signed upload capability can outlive role/draft changes for its provider TTL|Reconcile orphan objects through supported Storage APIs after capabilities expire; plan safe cleanup before scale|
|Low|Existing signed page URLs remain usable until expiry; copying/screenshots possible|Document capability semantics; never market as DRM or guaranteed copy prevention|
|Low|Free-tier backup/retention and egress are finite; ZIP contains no hosted data backup|Create owner-approved secure backup/restore and monitoring procedures|
|Low|ESLint 9 reports an upstream support/deprecation warning despite zero current npm advisories|Evaluate a compatible maintenance update in a separate reviewed change; keep lint enabled|

These are review gaps/design limitations/configuration warnings, not a claim that
all represent exploitable vulnerabilities. No unresolved reproducible failing
application test is knowingly left in the handoff; the current test report is the
authoritative record if any check fails.

## Report format and release boundary

For each finding: severity/confidence, exact commit, route/role, sanitized minimal
steps/request, expected/observed behavior, impact, proposed fix and regression test.
Do not store tokens, passwords, signed object URLs, private files or message text
in Git/issues/reports. Notify the owner privately of credential exposure and
coordinate rotation; do not rotate unrelated credentials or delete data silently.

Return a go/no-go recommendation with unresolved findings, accessibility results,
mobile scores and restoration evidence. Owner approval is required separately
for a public launch. No future-version/payment features belong in this review.
