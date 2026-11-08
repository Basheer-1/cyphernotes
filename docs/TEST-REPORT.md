# Final developer handoff test report

**Milestone 9: Development Complete — Pending Independent Security Review.**
Test date:8November2026 (Asia/Karachi). Public launch remains disabled.
Evidence is scoped below; neither penetration-test certification nor full WCAG
conformance is claimed. No bearer link, production account mutation or paid plan
was used. Existing notes/accounts/records were preserved.

## Executed main verification run

| Command | Result | Duration |
| --- | --- | --- |
| `npm run lint` | Passed | 7.6 s |
| `npm run typecheck` | Passed | 4.9 s |
| `npm run typecheck:edge` | Passed | 1.6 s |
| `npm run test:security` | Passed | 3.6 s |
| `npm run test:auth` | Passed | 0.9 s |
| `npm run test:notes` | Passed | 0.6 s |
| `npm run test:browse` | Passed | 0.9 s |
| `npm run test:contact` | Passed | 0.4 s |
| `npm run test:media` | Passed | 0.6 s |
| `npm run test:conversion` | Passed | 2.6 s |
| `npm run test:production` | Passed | 0.5 s |
| `npm run build` | Passed | 26.9 s |
| `npm run test:launch` | Passed | 1.0 s |
| `npm run test:auth:http` | Passed | 37.9 s |
| `npm run audit:secrets` | Passed | 0.6 s |
| `npm audit --audit-level=moderate` | Passed | 7.8 s |

All 16 checks passed; no failing check remains in this run. Detailed captured
outputs/exit codes are in `reports/handoff-automated.json`. npm audit covers the
installed locked tree, including development dependencies, and reports zero known
advisories. This is point-in-time evidence, not a future vulnerability guarantee.

## Browser and feature verification

| Area | Result | Evidence and scope |
| --- | --- | --- |
|Login/logout, real Next Server Actions|Passed|Fresh Chromium run with isolated Auth/REST fixtures|
|Five blocking-route pages|Passed|Admin/staff/new draft/detail/preview; anonymous denied, authorized renders|
|Contributor/admin/peer ownership|Passed|Real app guards with distinct fixture identities; SQL RLS separately tested|
|Private inbox|Passed|Fixture submission, escaped contents, read/unread/filter/delete; anonymous/contributor denial|
|Contact failed-send recovery|Passed|First send rejected; controlled fields retained; new token retry saves exactly once|
|Search/tags and note-card metadata|Passed|Full-text controls/filter/sort/tag persistence, department displayed once|
|Mobile layout/theme/console|Passed|Isolated Chromium narrow layout/shared theme; no hydration/blocking-route errors|
|PDF/conversion/media rules|Passed|Validation, PDF.js asset/version/conversion and media-policy unit tests plus SQL|
|Real PDF upload/conversion/publish/viewer workflow|Passed — owner acceptance|Previously accepted Milestone 5; not replayed destructively against existing content|
|Real Turnstile and Admin Inbox receipt|Passed — owner acceptance|Corrected secret/host; owner confirmed successful protected send/inbox; Edge POST200 observed|
|Fresh full hosted staff account lifecycle/upload|Not Verified|No real passwords/session supplied; isolated app/SQL coverage is not a fresh live lifecycle test|

Full browser output is in `reports/handoff-browser.json`. Fixtures deliberately
mock provider responses and do not prove real Cloudflare risk decisions. A fresh
real token is never fabricated or accepted through a deployed test bypass.

## Hosted read-only / negative checks

| Check | Result | Scope |
| --- | --- | --- |
|Ten hosted migration versions match local filenames|Passed|History inspection and fresh isolated apply of all migrations|
|RLS on all application tables|Passed|Eight public plus two private counters inspected|
|Private buckets|Passed|PDF 20 MiB and WebP 1 MiB; both public=false|
|Anonymous staff/file/render/page/inbox reads|Passed|Denied or empty through actual public API|
|Original PDF public URL|Passed|Access denied|
|Page-image signing and actual expiry|Passed|Real WebP fetched; TTL 60 seconds; actual expired capability rejected|
|Persistent viewer counters|Passed|Counters observed after signing; transactional cap SQL regressions|
|Invalid CAPTCHA and direct anonymous writer|Passed|Actual Edge 403 and RPC 401 after configuration correction; no message inserted|
|Hosted security advisor|Passed with warning|No RLS finding; leaked-password-protection WARN retained/documented|
|Auth dashboard settings|Passed — owner confirmation|Site URL, public signup disabled and approved redirects; management settings not independently readable|
|Vercel build/protection/closed gate|Passed|Final deployment inspected after push; final identity supplied with delivery|

Hosted evidence: `reports/hosted-security.json`, `hosted-contact-security.json`,
`readiness.json` and `contact-incident.json`. Current database messages need not
remain present after owner inbox testing; receipt is not inferred from a current
row-content query. No private contact contents were exported.

## Performance/accessibility

Fresh local production audit: `reports/browser-audit-handoff.json`.

| Page | Performance | Accessibility | Best practices | SEO |
| --- | --- | --- | --- | --- |
|Home|73|100|100|100|
|Browse|98|100|100|90|
|About|97|100|100|100|
|Contact|95|100|100|100|

The Home sample missed the 90+ target due to 1,358.5 ms main-thread blocking time;
LCP was 2,403.8 ms and CLS 0. Dedicated sequential Home repetitions are retained in
`reports/browser-audit-handoff-home-repeat-*.json` to assess reproducibility. Both dedicated sequential Home repeats scored 96,
with accessibility/best practices 100. The slowdown did not repeat in those runs;
its cause is unproven, so the variance remains an independent-review risk.
Earlier same-code samples were 97/97/97/93. No low sample is discarded or replaced
with the best score. Seven public routes in both themes had zero axe A/AA
violations and no page errors. These are local, real-widget-not-loaded results.

Not Verified on the final protected hosted target: mobile Lighthouse with real
network/CDN conditions and activated real Turnstile; real-widget accessibility,
full keyboard/screen-reader acceptance; Safari/Firefox/physical low-end phones.
There is no authenticated browser/CLI/OIDC session here, and URL-fetch connector
tools create bearer links. The owner declined those links; no workaround was
attempted. These gaps are accepted for development handoff and assigned to the
independent reviewer. They are not silently marked Passed.

## Failed, Not Verified and residual risks

**Failed executable checks: none.** One recorded local Home Lighthouse sample
failed the 90+ performance target; see measurements above. Historical Contact failures were traced
to invalid secret and malformed allowed-host config, corrected and retested.

**Not Verified:** independent penetration/load testing, broad cross-browser/device
coverage, full assistive-technology/WCAG certification, final hosted performance,
backup restoration and a new real staff upload/publish lifecycle. Load testing
must have its own owner-approved limits; do not consume free-tier quotas blindly.

SECURITY-REVIEW.md assigns severity and recommended mitigation for the remaining
review gaps and known limitations: leaked-password warning, baseline inline CSP,
global abuse budgets, basic PDF validation, upload capabilities/orphans, finite
backups and inevitable screenshot/network copying. These are distinct from an
unresolved reproducible failing application test.

## Reproduce safely

```sh
npm ci
npm run lint
npm run typecheck
npm run typecheck:edge
npm run test:security
npm run test:auth
npm run test:notes
npm run test:browse
npm run test:contact
npm run test:media
npm run test:conversion
npm run test:production
npm run build
npm run test:launch
npm run test:auth:http
npm run audit:secrets
npm audit --audit-level=moderate
```

Run `npm run test:auth:routes` for development HTTP fixtures. Chromium mode and
optional Lighthouse/axe paths are in DIAGNOSTICS.md/PRODUCTION.md; install tools
separately from production dependencies. Fixture and audit servers bind loopback;
production HTTP tests open only their local child gate. Never open the hosted
launch gate or run destructive SQL fixtures against the owner's database.

The latest GitHub source/ZIP and gated Vercel build constitute the development
handoff. Public launch remains a separate unapproved operation. Stop here.
